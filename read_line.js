const fs=require('fs');
const lines=fs.readFileSync('src/main.jsx','utf8').split(/\r?\n/);
const i=lines.findIndex(l=>l.includes('page==="settings"'));
fs.writeFileSync('settings_line.txt',lines[i]);
console.log('line',i+1,'len',lines[i].length);