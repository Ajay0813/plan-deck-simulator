import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'

// The privileged program accepts no commands or paths from the browser.
// It only checks for the existence of two flags and exits after five minutes.
const program=String.raw`
use strict;
use warnings;
use Fcntl qw(:flock SEEK_SET);
my ($id,$mode)=@ARGV;
($mode)=$mode =~ /^(system|local)$/; die unless defined $mode;
($id)=$id =~ /^([0-9a-f]{24})$/; die unless defined $id;
my $dir="/private/tmp/plan-deck-$id";
my $file=$mode eq 'system' ? '/private/etc/hosts' : "$dir/hosts";
my $host="pd-$id.test";
my $bad="127.0.0.2 $host # plan-deck-$id\n";
my $good="127.0.0.1 $host # plan-deck-$id\n";
my ($offset,$active);
sub change {
  my ($from,$to)=@_;
  open(my $f,'+<',$file) or die "$!";
  flock($f,LOCK_EX) or die;
  local $/;
  my $data=<$f>;
  if (!$from) {
    die "unexpected hosts format" unless $data =~ /\n\z/ && index($data,$host)<0;
    $offset=length($data);
  } else {
    $offset=index($data,$from);
    die "test line changed" if $offset<0;
  }
  my $tail=substr($data,$offset+length($from));
  seek($f,$offset,SEEK_SET) or die;
  my $output=$to.$tail;
  if (length $output) {syswrite($f,$output)==length($output) or die;}
  my ($size)=($offset+length($output)) =~ /^([0-9]+)$/;
  truncate($f,$size) or die;
  $active=$to;
  close($f) or die;
}
END { change($active,'') if $active; }
$SIG{TERM}=$SIG{INT}=$SIG{HUP}=sub {exit 1};
exit if -e "$dir/stop";
change('',$bad);
my $end=time+($mode eq "system" ? 300 : 1830);
while(time<$end && ! -e "$dir/stop") {
  change($bad,$good) if $active eq $bad && -e "$dir/fix";
  select(undef,undef,undef,0.2);
}
`
export function fixture(id,system){
  if(!/^[a-f0-9]{24}$/.test(id)) throw Error('invalid id')
  const dir='/private/tmp/plan-deck-'+id
  mkdirSync(dir,{mode:0o700})
  const file=system?'/private/etc/hosts':dir+'/hosts'
  if(!system)writeFileSync(file,'127.0.0.1 localhost\n')
  const original=readFileSync(file,'utf8')
  const host='pd-'+id+'.test'
  const line=()=>readFileSync(file,'utf8').split('\n').find(l=>l.includes(host))
  const signal=name=>writeFileSync(dir+'/'+name,'',{flag:'wx'})
  let done,error,finished=false
  async function until(ip){
    for(let i=0;i<600;i++){
      if(error)throw error
      if(finished)throw Error('hosts helper ended')
      if(line()?.startsWith(ip+' '))return
      await wait(200)
    }
    throw Error('hosts timeout')
  }
  return {host,line,dir,
    async start(){
      const run=promisify(execFile)
      done=(system ? run('/usr/bin/osascript',['-e','on run argv','-e',
        'do shell script "/usr/bin/perl -T -e " & quoted form of (item 1 of argv) & " '+id+' system" with administrator privileges','-e','end run','--',program])
        :run('/usr/bin/perl',['-T','-e',program,id,'local']))
        .catch(e=>{error=Error(e.stderr||'helper failed')}).finally(()=>{finished=true})
      await until('127.0.0.2')
    },
    async fix(){signal('fix');await until('127.0.0.1')},
    async stop(){
      signal('stop')
      await done
      if(error)console.error(error);if(line())throw Error('temporary entry remains: '+host)
      return readFileSync(file,'utf8')===original
    }
  }
}
