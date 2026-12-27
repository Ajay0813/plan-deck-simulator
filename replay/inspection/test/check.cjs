const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

(async () => {
  const vite = await import("vite");
  const browser = await chromium.launch({channel:"chrome"});
  try {
    const p = await browser.newPage({reducedMotion:"reduce"});
    p.setDefaultTimeout(3500);
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    const loc = s => p.locator(s), card = k => loc('[data-card="'+k+'"]');
    const key = k => p.keyboard.press(k);
    const camera = () => loc(".rpi-world").evaluate(e=>getComputedStyle(e).transform);
    const seek = async m => {
      await loc("input").evaluate((el,n)=>{
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,n);
        el.dispatchEvent(new Event("input",{bubbles:true}));
      },m*60);
      await p.waitForFunction(n=>document.querySelector("input").valueAsNumber===n,m*60);
    };
    const visible = async selector => assert(await loc(selector).evaluateAll(nodes=>{
      const rect=document.querySelector(".rpi-stage").getBoundingClientRect();
      return nodes.length && nodes.every(n=>{
        const b=n.getBoundingClientRect();
        return b.left>=rect.left && b.right<=rect.right && b.top>=rect.top && b.bottom<=rect.bottom &&
          n.scrollWidth<=n.clientWidth && n.scrollHeight<=n.clientHeight;
      });
    }),selector);
    const focusedCard = () => p.evaluate(() => document.activeElement.dataset.card);
    async function switchToPlan(plan, title) {
      await card(plan).click();
      assert.equal(await loc("aside h2").innerText(), title);
      assert.equal(await loc("aside pre, aside [data-link=raw]").count(),0);
      assert.match(await loc("aside").innerText(),/아직 실행/);
      assert(await loc("aside h2").evaluate(e=>document.activeElement===e));
      await key("Escape");
      assert.equal(await focusedCard(),plan);
      await visible(".pd-card:focus");
    }
    async function walkCards() {
      const order=["retry","decision","test","ui","api"];
      for(let n=0;n<12 && !await focusedCard();n++) await key("Shift+Tab");
      for(const k of order) {
        assert.equal(await focusedCard(),k);
        await visible(".pd-card:focus-visible");
        await key("Shift+Tab");
      }
      for(const k of order.reverse()) {
        await key("Tab");
        assert.equal(await focusedCard(),k);
        await visible(".pd-card:focus-visible");
      }
      await key("Escape");
      assert.equal(await focusedCard(),"decision");
      await visible(".pd-card:focus");
    }
    for (const dev of [true,false]) {
      const opts={host:"127.0.0.1",port:45187};
      const server=dev?await (await vite.createServer({server:opts})).listen():await vite.preview({preview:opts});
      try {
        const url=server.resolvedUrls.local[0]+"replay/";
        for (const [width,height] of [[1280,720],[1440,900]]) {
          await p.setViewportSize({width,height});
          await p.goto(url);
          await card("decision").waitFor();
          assert.equal(await loc(".pd-card").count(),5);
          assert.equal(await loc("input").inputValue(),"2520");
          await visible(".pd-card");
          assert(await loc(".pd-print").first().evaluate(async el=>{
            const i=new Image();i.src=getComputedStyle(el).backgroundImage.slice(5,-2);await i.decode();return i.naturalWidth>0;
          }));
          if(dev) await p.screenshot({path:"output/playwright/table-"+width+".png"});
          await p.getByRole("button",{name:"사용법"}).click();
          await key("ArrowRight");assert.equal(await loc("input").inputValue(),"2520");
          await key("Escape");
          await p.getByRole("button",{name:"이벤트 기록"}).click();
          assert.equal(await loc(".pd-log").count(),9);
          assert.doesNotMatch(await loc("dialog").innerText(),/E10|E13/);
          await loc(".pd-log").nth(2).click();
          assert.equal(await loc("input").inputValue(),"2040");
          await seek(42);
          await card("decision").click();
          await visible(".pd-card");
          const tools=await loc(".rpi-tools").boundingBox();
          assert(tools.x+tools.width<=(await loc("aside").boundingBox()).x);
          await loc("[data-link=refE07]").click();
          assert.equal(await loc("aside [data-link^=ref]").count(),2);
          await loc(".rpi-jump").click();
          assert.equal(await loc("input").inputValue(),"2040");
          assert.equal(await loc("aside").count(),0);
          await seek(42);
          assert.equal(await loc("[data-highlight=true]").getAttribute("data-card"),"decision");
          const fit=await camera();
          const world=await loc(".pd-world").boundingBox();
          const x=world.x+world.width*0.47,y=world.y+world.height*0.12;
          await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+45,y+25);await p.mouse.up();
          assert.notEqual(await camera(),fit);
          await key("f");assert.equal(await camera(),fit);
          await p.mouse.move(680,310);await p.mouse.wheel(0,-110);
          await p.waitForFunction(m=>getComputedStyle(document.querySelector(".rpi-world")).transform!==m,fit);
          await card("test").focus();await key("Tab");
          const before=await camera();
          await key("Enter");await loc("aside").waitFor();
          assert.equal(await loc("aside h2").innerText(),"담당자 결정 대기");
          assert.equal(await loc("[aria-expanded=true]").count(),1);
          await visible('[data-card=decision]');
          assert(await loc("[data-link=refE05]").evaluate(e=>e.getBoundingClientRect().bottom<=e.parentElement.getBoundingClientRect().bottom));
          if(dev) await p.screenshot({path:"output/playwright/detail-"+width+".png"});
          for(const [id,raw] of [["E07","Received: undefined"],["E04",'"enabled": true'],["E05","data.notificationEnabled"]]){
            const link=loc("[data-link=ref"+id+"]");
            await link.click();assert.match(await loc("pre").innerText(),new RegExp(raw));
            await key("Backspace");assert(await link.evaluate(e=>e===document.activeElement));
          }
          await key("Escape");assert.equal(await camera(),before);
          assert(await card("decision").evaluate(e=>e===document.activeElement));
          for(let i=0;i<10;i++)await key("+");
          const high=await camera();await key("Enter");await visible('[data-card=decision]');
          await key("Escape");assert.equal(await camera(),high);
          await key("f");
          await card("decision").click();
          await walkCards();
          assert.equal(await camera(),fit);
          await card("decision").click();
          await loc("[data-link=refE07]").click();
          await loc("pre").waitFor();
          await switchToPlan("retry","통합 테스트 재실행");
          await card("retry").click();
          assert.match(await loc("aside").innerText(),/아직 실행/);
          await key("Escape");
          await seek(34);assert.equal(await loc(".pd-card").count(),3);
          assert.match(await card("test").innerText(),/1건 실패/);
          for(const m of [38,42,46,52,56,60]){
            await seek(m);await visible(".pd-card");
            if(m===38) {
              assert.equal(await card("retry").count(),0);
              assert.match(await card("decision").innerText(),/AI 제안/);
            }
            if(m===42) {
              assert.match(await card("decision").innerText(),/담당자 결정 대기/);
              assert.match(await card("retry").innerText(),/미실행/);
            }
            if(m===46 || m===52) {
              assert.match(await card("decision").innerText(),/담당자 결정 기록/);
              assert.equal(await card("ui").getAttribute("data-event"),m===46?"E05":"E11");
              assert.match(await card("retry").innerText(),/미실행/);
              await card("ui").click();
              if(m===52) {
                await loc("[data-link=raw]").click();
                assert.equal(await loc("pre").innerText(),"setChecked(data.enabled)");
                await key("Backspace");
                await loc("[data-link=historyE05]").click();
              }
              await loc("[data-link=raw]").click();
              assert.equal(await loc("pre").innerText(),"setChecked(data.notificationEnabled)");
              await key("Escape");
            }
            if(m===56) {
              assert.match(await card("retry").innerText(),/재검증 중/);
              assert.doesNotMatch(await loc("body").textContent(),/E13|12건 통과/);
            }
          }
          assert.match(await card("retry").innerText(),/12건 통과/);
          assert.equal(await loc("[data-highlight=true]").getAttribute("data-card"),"retry");
          assert.match(await card("test").innerText(),/이후 해결/);
          if(dev) await p.screenshot({path:"output/playwright/result-"+width+".png"});
          await card("retry").click();await loc("[data-link=raw]").click();
          assert.match(await loc("pre").innerText(),/12 passed/);
          await key("ArrowLeft");assert.equal(await loc("aside").count(),0);
          await seek(42);await card("decision").click();
          assert.doesNotMatch(await loc("body").textContent(),/E1[0-3]|12 passed|이후 해결/);
          await key("Escape");await key("ArrowRight");assert.equal(await loc("input").inputValue(),"2760");
          await card("decision").click();
          for (const id of ["E08","E09"]) {
            await loc("[data-link=history"+id+"]").click();
            assert.doesNotMatch(await loc("aside").innerText(),/사람의 결정|담당자가 서버 응답/);
            if(id==="E08") {
              assert.doesNotMatch(await loc("aside").innerText(),/E10/);
              assert.equal(await loc("[data-link=refE07]").count(),1);
            } else {
              assert.equal(await loc("[data-link=refE08]").count(),1);
              assert.equal(await loc("[data-link=refE07]").count(),0);
              assert.match(await loc("[data-link=relatedE10]").innerText(),/이후 해결 · 46:00/);
            }
            await key("Backspace");
            assert.match(await loc("aside").innerText(),/사람의 결정/);
          }
          await key("Escape");
          await loc("input").focus();await key("ArrowLeft");assert.equal(await loc("input").inputValue(),"2759");
          await loc(".pd-play").click();await card("ui").click();
          assert.equal(await loc(".pd-play").getAttribute("aria-label"),"재생");
          await key("Escape");
          console.log(dev?"dev":"preview",width,"PASS");
        }
        await seek(60);await card("retry").click();
        await loc("[data-link=raw]").click();
        await seek(42);
        assert.equal(await loc("aside").count(),0);
        assert.doesNotMatch(await loc("body").textContent(),/E1[0-3]|12 passed|이후 해결/);
        await card("decision").click();
        await p.setViewportSize({width:1280,height:720});
        await key("Escape");await visible(".pd-card");
        assert.equal(await focusedCard(),"decision");
        await card("decision").click();await key("ArrowLeft");await key("ArrowLeft");
        assert.equal(await loc("aside").count(),0);
        assert(await loc(".rpi-stage").evaluate(e=>e===document.activeElement));
        await p.goto(url+"?sample=expiry");
        await card("review").click();await loc("[data-link=refmiss]").click();
        assert.match(await loc("aside").innerText(),/캐시 조기 만료/);
        await switchToPlan("check","캐시 재검사");
        await key("ArrowRight");assert.equal(await loc("input").inputValue(),"420");
        const marker=loc(".pd-mark[data-kind=resolved]");
        await marker.hover();await marker.locator("span").waitFor();
        assert.match(await marker.innerText(),/사람의 결정 · 60초 유지 결정 · 코드 수정 · 단위 수정/);
        assert.match(await marker.getAttribute("aria-label"),/사람의 결정.*코드 수정/);
        assert.deepEqual(await marker.locator("i").allInnerTexts(),["◆","✎"]);
        assert(await marker.locator("i").evaluateAll(([a,b])=>a.getBoundingClientRect().right<=b.getBoundingClientRect().left));
        assert.match(await card("cache").innerText(),/60000/);
        await seek(9);assert.match(await card("probe").innerText(),/이후 해결/);
        assert.doesNotMatch(await card("probe").innerText(),/\d+건/);
        await seek(5);assert.doesNotMatch(await loc("body").textContent(),/60000|이후 해결|캐시 검사 통과/);
        await loc(".pd-head a").click();await p.getByText("내 덱",{exact:true}).first().click();
        await p.getByText("저장된 덱",{exact:true}).first().waitFor();
        console.log("expiry + simulator PASS");
        if(dev) {
          // Inject a test-only session into Vite. No fixture routes in production.
          const sample = await import("../../samples.ts");
          const get = kind => sample.expirySession.events.find(e=>e.kind===kind);
          const bad = {...get("resolved"),t:1,id:"invalid",title:"승인 주장",resolves:["future"]};
          const gate = {...get("blocked"),t:2,refs:[]};
          const events = [bad,gate,{...get("proposal"),refs:[]},
            {...get("resolved"),card:"audit",t:4}, {...get("failure"),t:5,id:"future",refs:[]}];
          const pattern = /\/replay\/samples\.ts(\?.*)?$/;
          async function fixture(events) {
            await p.route(pattern, route=>route.fulfill({contentType:"application/javascript",
              body:"export const handoffSession="+JSON.stringify({id:"boundary",events})+",expirySession={id:'expiry'};"}));
            await p.goto(url);
            await card("review").waitFor();
            await p.unroute(pattern);
          }
          const renewal={...get("blocked"),id:"renew",t:10,refs:[],planned:"두 번째 검사"};
          await fixture([...sample.expirySession.events,renewal]);
          await seek(10);
          assert.match(await card("check").innerText(),/두 번째 검사/);
          assert.doesNotMatch(await card("review").innerText(),/AI 제안/);
          await card("check").click();
          assert.match(await loc("aside").innerText(),/아직 실행/);
          await seek(9);
          assert.equal(await loc("aside").count(),0);
          assert.match(await card("check").innerText(),/통과/);
          assert.doesNotMatch(await loc("body").textContent(),/두 번째 검사/);
          await fixture([...sample.expirySession.events.slice(0,4),{...get("resolved"),card:"cache"}]);
          await seek(7);
          assert.match(await card("cache").innerText(),/ttlMs = 60/);
          await card("review").click();
          assert.match(await loc("aside").innerText(),/변환을 승인했습니다/);
          await key("Escape");
          await card("cache").click();
          assert.equal(await loc("[data-link=historyaccept]").count(),1);
          console.log("renewal + source card integrity PASS");
          for (const patch of [{resolves:["missing"],supersedes:["config"]},{resolves:["gate","miss"]}]) {
            await fixture([...sample.expirySession.events.slice(0,4),{...get("resolved"),...patch}]);
            await seek(7);
            assert.match(await card("review").innerText(),/담당자 결정 대기/);
            assert.equal(await loc(".pd-mark[data-kind=unresolved]").count(),1);
            assert.equal(await loc(".pd-mark[data-kind=resolved]").count(),0);
            assert.match(await loc(".pd-summary").innerText(),/accept ·/);
            await card("cache").click();
            assert.equal(await loc("[data-link=relatedaccept]").count(),0);
            await key("Escape");await card("review").click();
            assert.match(await loc("aside").innerText(),/미결정/);
            await loc("[data-link=historyaccept]").click();
            assert.match(await loc("aside").innerText(),/미확정 기록/);
            assert.equal(await loc("aside [data-link^=ref]").count(),0);
            await seek(5);
            assert.equal(await loc("aside").count(),0);
            assert.doesNotMatch(await loc("body").textContent(),/accept|미확정 기록|변환을 승인/);
          }
          console.log("rejected supersession + mixed gate and failure PASS");
          await fixture(events);
          await seek(1);
          assert.match(await card("review").innerText(),/결정 미확정/);
          assert.equal(await loc(".pd-mark[data-kind=resolved]").count(),0);
          await card("review").click();
          assert.match(await loc("aside").innerText(),/미확정 기록 · 승인 주장/);
          assert.doesNotMatch(await loc("body").innerText(),/future|60초 유지 결정/);
          await key("Escape");await seek(3);
          assert.match(await card("review").innerText(),/담당자 결정 대기/);
          await seek(4);await card("review").click();
          assert.match(await loc("aside").innerText(),/변환을 승인했습니다/);
          assert.match(await loc("aside").innerText(),/초를 밀리초로/);
          await seek(3);
          assert.equal(await loc("aside").count(),0);
          assert.doesNotMatch(await loc("body").textContent(),/60초 유지 결정|변환을 승인했습니다/);
          console.log("unresolved + cross-card decision + rewind PASS");
        }
      }finally{await server.close()}
    }
    await p.goto(require("node:url").pathToFileURL(process.cwd()+"/Plan Deck.html").href);
    await p.getByText("내 덱",{exact:true}).first().click();
    await p.getByText("저장된 덱",{exact:true}).first().waitFor();
    assert.deepEqual(errors,[]);console.log("offline PASS");
  }finally{await browser.close()}
})();
