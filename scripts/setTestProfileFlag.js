/** One-off: toggle disableDynamicTitle on the WV Panel Test profile in the
 *  wv instance config. Run while the instance is STOPPED (config is only
 *  read at startup, and a running instance re-saves over external edits).
 *  Usage: node scripts/setTestProfileFlag.js on|off */
const fs = require('fs')
const p = 'D:/Env/TabbyEnv/instances/wv/data/config.yaml'
const on = process.argv[2] !== 'off'
let s = fs.readFileSync(p, 'utf8')
s = s.replace(/^(\s+disableDynamicTitle: .*\n)/m, '')   // strip any existing line
if (on) {
    const m = /^(\s+)name: WV Panel Test$/m.exec(s)
    if (!m) { console.error('profile not found'); process.exit(1) }
    s = s.replace(/^(\s+)name: WV Panel Test$/m, `$1name: WV Panel Test\n$1disableDynamicTitle: true`)
}
fs.writeFileSync(p, s)
console.log(on ? 'disableDynamicTitle: true inserted' : 'disableDynamicTitle removed')
console.log(/disableDynamicTitle/.test(fs.readFileSync(p, 'utf8')) ? 'verified in file' : 'VERIFY FAILED')
