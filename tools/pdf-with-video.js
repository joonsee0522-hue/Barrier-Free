// 발표자료 PDF의 여러 쪽에 시연 영상을 직접 넣는다 (Adobe Acrobat/Reader에서 PDF 안에서 재생)
// 사용: node tools/pdf-with-video.js 원본.pdf 결과.pdf 목록.json
// 목록: [{"page":5,"file":"video/a.mp4","url":"https://...","rect":[왼쪽,아래,오른쪽,위]}] (자리는 pt)
const fs = require('fs'); const [src, out, list] = process.argv.slice(2), items = JSON.parse(fs.readFileSync(list, 'utf8'));
const buf = fs.readFileSync(src), txt = buf.toString('latin1');
const prev = +txt.slice(txt.lastIndexOf('startxref') + 9).trim().split(/\s/)[0], tr = txt.slice(txt.lastIndexOf('trailer'));
let size = +/\/Size (\d+)/.exec(tr)[1]; const root = +/\/Root (\d+)/.exec(tr)[1], info = +/\/Info (\d+)/.exec(tr)[1];
// 상호 참조표로 객체 위치 찾기
const off = {}; { const L = txt.slice(prev).split('\n'); const [a, n] = L[1].trim().split(' ').map(Number); for (let i = 0; i < n; i++) off[a + i] = parseInt(L[2 + i], 10); }
const get = n => { const s = txt.indexOf('obj', off[n]) + 3; return txt.slice(s, txt.indexOf('endobj', s)).trim(); };
const pages = []; (function walk(n) { const o = get(n); if (/\/Type\s*\/Pages/.test(o)) /\/Kids\s*\[([^\]]*)\]/.exec(o)[1].match(/\d+ 0 R/g).forEach(r => walk(parseInt(r, 10))); else pages.push(n); })(+/\/Pages (\d+)/.exec(get(root))[1]);
const objs = [], O = (n, body, stream) => objs.push([n, body, stream]);
items.forEach((it, no) => {
const vid = fs.readFileSync(it.file), pn = pages[it.page - 1], box = it.rect.join(' '), w = it.rect[2] - it.rect[0], ht = it.rect[3] - it.rect[1], url = it.url, name = 'demo' + (no + 1); let page = get(pn);
const N = {}; ['emb', 'fs', 'inst', 'cfg', 'content', 'settings', 'ap', 'rm', 'link'].forEach(k => N[k] = size++);
const R = k => N[k] + ' 0 R';
O(N.emb, `<</Type/EmbeddedFile/Subtype/video#2Fmp4/Params<</Size ${vid.length}>>/Length ${vid.length}>>`, vid);
O(N.fs, `<</Type/Filespec/F(${name}.mp4)/UF(${name}.mp4)/EF<</F ${R('emb')}>>>>`);
O(N.inst, `<</Type/RichMediaInstance/Subtype/Video/Asset ${R('fs')}>>`);
O(N.cfg, `<</Type/RichMediaConfiguration/Subtype/Video/Name(${name})/Instances[${R('inst')}]>>`);
O(N.content, `<</Type/RichMediaContent/Assets<</Names[(${name}.mp4) ${R('fs')}]>>/Configurations[${R('cfg')}]>>`);
O(N.settings, `<</Type/RichMediaSettings/Activation<</Type/RichMediaActivation/Condition/XA/Configuration ${R('cfg')}/Presentation<</Type/RichMediaPresentation/Style/Embedded/Transparent false/Toolbar true/NavigationPane false>>>>/Deactivation<</Type/RichMediaDeactivation/Condition/PC>>>>`);
O(N.ap, `<</Type/XObject/Subtype/Form/BBox[0 0 ${w} ${ht}]/Resources<<>>/Length 0>>`, Buffer.alloc(0));
O(N.rm, `<</Type/Annot/Subtype/RichMedia/Rect[${box}]/F 4/NM(${name})/Contents(demo video)/P ${pn} 0 R/AP<</N ${R('ap')}>>/RichMediaContent ${R('content')}/RichMediaSettings ${R('settings')}>>`);
O(N.link, `<</Type/Annot/Subtype/Link/Rect[${box}]/Border[0 0 0]/F 4/A<</S/URI/URI(${url})>>>>`); // 영상을 못 트는 PDF 보기 앱에서는 웹 영상이 열린다
page = page.replace(/\/Annots\s*\[[^\]]*\]/, ''); O(pn, page.replace(/>>$/, `/Annots[${R('link')} ${R('rm')}]>>`));
});
O(root, get(root).replace(/>>$/, '/Version/1.7/Extensions<</ADBE<</BaseVersion/1.7/ExtensionLevel 3>>>>>>'));
const parts = [buf, Buffer.from('\n')]; let at = buf.length + 1; const pos = {};
for (const [n, b, s] of objs) { pos[n] = at; const x = Buffer.concat([Buffer.from(`${n} 0 obj\n${b}\n`, 'latin1'), ...(s ? [Buffer.from('stream\n'), s, Buffer.from('\nendstream\n')] : []), Buffer.from('endobj\n')]); parts.push(x); at += x.length; }
let x = 'xref\n'; Object.keys(pos).map(Number).sort((a, b) => a - b).forEach(n => { x += `${n} 1\n${String(pos[n]).padStart(10, '0')} 00000 n \n`; });
parts.push(Buffer.from(x + `trailer\n<</Size ${size}/Root ${root} 0 R/Info ${info} 0 R/Prev ${prev}>>\nstartxref\n${at}\n%%EOF\n`)); fs.writeFileSync(out, Buffer.concat(parts));
console.log(`${pages.length}쪽, 영상 ${items.length}개 넣음, ${(fs.statSync(out).size / 1e6).toFixed(1)}MB`);
