// AirPlay 接收：由接著大屏的電腦執行 UxPlay（https://github.com/FDH2/UxPlay），這裡負責啟動、停止與看守
// macOS 已內建「AirPlay 接收器」，不需要 UxPlay
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

function findUxplay() {
  const exe = process.platform === 'win32' ? 'uxplay.exe' : 'uxplay';
  const dirs = [...String(process.env.PATH || '').split(path.delimiter).filter(Boolean),
    ...(process.platform === 'win32' ? ['C:\\msys64\\ucrt64\\bin', 'C:\\Program Files\\UxPlay'] : ['/usr/local/bin', '/usr/bin', '/opt/homebrew/bin'])];
  return [process.env.UXPLAY, ...dirs.map((d) => path.join(d, exe))].find((p) => p && fs.existsSync(p)) || null;
}

function createAirplay(dataDir) {
  const FILE = path.join(dataDir, 'airplay.json');
  const REG = path.join(dataDir, 'airplay-clients.txt'); // UxPlay 記住已輸入過 PIN 的裝置
  const makePin = () => String(crypto.randomInt(1e4)).padStart(4, '0'); // AirPlay 規定是 4 碼
  let conf;
  try { conf = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
  conf = { enabled: !!(conf && conf.enabled), pin: conf && /^\d{4}$/.test(conf.pin) ? conf.pin : makePin() };
  const name = ('NovaScreen ' + os.hostname().replace(/\.local$/i, '')).slice(0, 40);
  let child = null, retry = null, error = '';

  function stop() {
    clearTimeout(retry); retry = null;
    const c = child; child = null;
    if (c) c.kill();
  }
  function start() {
    stop(); error = '';
    if (!conf.enabled) return;
    const bin = findUxplay();
    if (!bin) { retry = setTimeout(start, 15e3); retry.unref(); return; } // 之後才安裝也會自動啟動
    // 不可以加 windowsHide：Windows 會連 UxPlay 的畫面視窗一起藏起來
    const args = ['-n', name, '-nh', '-pin', conf.pin, '-reg', REG, '-nohold'];
    if (process.platform !== 'darwin') args.push('-fs'); // macOS 版 UxPlay 不支援全螢幕參數
    const c = child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let last = '';
    const keep = (d) => { const l = String(d).trim().split('\n').pop(); if (l) last = l.slice(0, 200); };
    c.stdout.on('data', keep); c.stderr.on('data', keep);
    const done = (msg) => {
      if (child !== c) return; // 是我們自己停掉的
      child = null; error = msg || 'UxPlay 已停止';
      console.log(`[${new Date().toLocaleString()}] AirPlay 接收程式停止：${error}（10 秒後重試）`);
      retry = setTimeout(start, 10e3); retry.unref();
    };
    c.on('error', (e) => done(e.message));
    c.on('exit', () => done(last));
    console.log(`[${new Date().toLocaleString()}] AirPlay 接收已開啟：${name}`);
  }
  // PIN 換了就要所有裝置重新輸入，所以一併清掉已記住的裝置
  function set(next) {
    const pin = /^\d{4}$/.test(next.pin) ? next.pin : conf.pin;
    if (next.enabled === conf.enabled && pin === conf.pin) return;
    if (pin !== conf.pin) fs.rmSync(REG, { force: true });
    conf = { enabled: next.enabled, pin };
    fs.writeFileSync(FILE, JSON.stringify(conf));
    start();
  }
  process.on('exit', stop);
  start();
  const state = () => (child ? 'running' : findUxplay() ? 'stopped' : process.platform === 'darwin' ? 'mac' : 'missing');
  return {
    set, makePin, state, name,
    get conf() { return { ...conf }; },
    status: () => ({ ...conf, name, platform: process.platform, installed: !!findUxplay(), running: !!child, error }),
  };
}
module.exports = { createAirplay };
