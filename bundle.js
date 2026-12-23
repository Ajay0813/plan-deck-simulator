import fs from "node:fs";
let html = fs
  .readFileSync("dist/index.html", "utf8")
  .replace('<meta charset="utf-8">', "")
  .replace('<html lang="ko">', '<html lang="ko"><meta charset="utf-8">');
for (let file of fs.readdirSync("dist/assets")) {
  let data = fs.readFileSync("dist/assets/" + file, "utf8");
  if (file.endsWith(".css"))
    html = html.replace(/<link[^>]+>/, () => "<style>" + data + "</style>");
  if (file.endsWith(".js"))
    html = html.replace(
      /<script[^>]*><\/script>/,
      () =>
        '<script type="module">' +
        data.replaceAll("</script", "<\\/script") +
        "</script>"
    );
}
fs.writeFileSync("Plan Deck.html", html);
