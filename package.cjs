// Produce a portable copy without changing the editable sources.
const fs = require('node:fs')
const path = require('node:path')
const read = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8')
const html = read('index.html').replace(/<script src="([a-z]+\.js)"><\/script>/g, (_, source) => {
  const script = read(source)
  if (/<\/script/i.test(script)) throw new Error('Unexpected closing tag in ' + source)
  return '<script>\n' + script + '</script>'
})
if (/<script src=/i.test(html)) throw new Error('Unbundled script')
fs.writeFileSync(path.join(__dirname, 'Periapsis.html'), html)
