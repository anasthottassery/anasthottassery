import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import subset from 'subset-font'
import * as icons from 'simple-icons'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=path=>JSON.parse(fs.readFileSync(path))
const c=read('config.json')
const font=fs.readFileSync('JetBrainsMono-Bold.ttf')
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const hash=s=>createHash('sha1').update(s).digest('hex').slice(0,7)
const photo=sharp(c.avatar)
const {width,height}=await photo.metadata()
const [left,top,scale]=c.crop, side=Math.round(scale*width)
const crop=photo.extract({left:Math.round(left*width),top:Math.round(top*height),width:side,height:side})
  .toColourspace('srgb').ensureAlpha()

// Every tile has a hard edge. Use smaller square samples for detail within it.
const grid=40, samples=3, resolution=grid*samples
const tiles=await crop.clone().resize(grid,grid).raw().toBuffer()
const detail=await crop.clone().resize(resolution,resolution)
  .sharpen({sigma:0.73,m1:0.55,m2:1.2}).raw().toBuffer()
const luma=(pixels,i)=>0.2126*pixels[i]+0.7152*pixels[i+1]+0.0722*pixels[i+2]
const thresholds=[67,98,121,144,170,229,256]
const tones=Array.from({length:resolution**2},(_,i)=>{
  const x=Math.floor((i%resolution)/samples),y=Math.floor(i/(resolution*samples))
  const tile=4*(y*grid+x)
  // Classify the entire tile at once so a partially covered edge never leaves a hole.
  if(tiles[tile+3]<96) return 0
  const distance=((x-17)/11)**2+((y-22)/9)**2
  const weight=detail[4*i+3]<110?0:0.2+0.62*Math.max(0,Math.min(1,2-distance))
  const level=luma(tiles,tile)*(1-weight)+luma(detail,4*i)*weight
  return 1+thresholds.findIndex(limit=>level<limit)
})

async function portraitLayer(shades,empty){
  const colors=[empty,...shades].map(hex=>Buffer.from(hex.slice(1),'hex'))
  const rgb=Buffer.alloc(tones.length*3)
  tones.forEach((tone,i)=>colors[tone].copy(rgb,3*i))
  const png=await sharp(rgb,{raw:{width:resolution,height:resolution,channels:3}})
    .resize({width:360,kernel:'nearest'}).png({palette:true,colours:16,dither:0}).toBuffer()
  const squares=seq(grid**2,i=>{
    const x=i%grid,y=Math.floor(i/grid)
    return box(32+x*9,31+y*9,8.22,8.22,'white',1.24,anim((x+y)*13))
  })
  return `<defs><mask id="portrait-grid" maskUnits="userSpaceOnUse" x="32" y="31" width="360" height="360">${squares}</mask></defs>
<image x="32" y="31" width="360" height="360" mask="url(#portrait-grid)" image-rendering="pixelated" xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="data:image/png;base64,${png.toString('base64')}"/>`
}

// Fixed fixture keeps offline renders reproducible.
function fixture(){
  const days=Array.from({length:365},(_,i)=>{
    const v=(i*137+Math.floor(i/6)*93)%211
    return {date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),contributionCount:i>=130&&i<148?4:v%5<2?0:1+v%4}
  })
  return {days,total:days.reduce((a,d)=>a+d.contributionCount,0),commits:321,prs:23,issues:8,stars:14,repos:10,
    languages:['Swift','JavaScript','Kotlin','Python','C','Other'].map((name,i)=>({name,size:[36,24,17,12,7,4][i]}))}
}
const cached=fs.existsSync('data/github.json')&&read('data/github.json')
const sample=!cached||cached.username!==c.username
const data=sample?fixture():cached
let longest=[],run=[]
for(const day of data.days){
  if(day.contributionCount) run.push(day.date)
  else if(day!==data.days.at(-1)) run=[]
  if(run.length>longest.length) longest=run.slice()
}
function percentages(){
  const all=data.languages.filter(a=>a.size>0)
  const total=all.reduce((sum,l)=>sum+l.size,0)
  const list=all.length>6?[...all.slice(0,5),{name:'Other',size:all.slice(5).reduce((a,l)=>a+l.size,0)}]:all
  const exact=list.map(l=>100*l.size/total), counts=exact.map(Math.floor)
  const ranked=counts.map((v,i)=>i).sort((a,b)=>(exact[b]%1)-(exact[a]%1))
  for(let i=0;i<ranked.length && counts.reduce((a,v)=>a+v,0)<100;i++) counts[ranked[i]]++
  return list.map((l,i)=>({...l,count:counts[i]}))
}
const langs=percentages()
const alphabet={
 A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',D:'1e11111111111e',E:'1f10101e10101f',F:'1f10101e101010',
 G:'0f10101711110e',H:'1111111f111111',I:'1f04040404041f',J:'0702020212120c',K:'11121418141211',L:'1010101010101f',
 M:'111b1515111111',N:'11191513111111',O:'0e11111111110e',P:'1e11111e101010',Q:'0e11111115120d',R:'1e11111e141211',
 S:'0f10100e01011e',T:'1f040404040404',U:'1111111111110e',V:'11111111110a04',W:'1111111515150a',X:'11110a040a1111',
 Y:'11110a04040404',Z:'1f01020408101f','.':'00000000000606',' ':'00000000000000'
}
const lineIcons={
 Java:'M5 12h13v3q0 6-6 6h-1q-6 0-6-6zM18 13h2q4 3-2 5M10 9C4 4 15 5 12 1M14 9Q12 7 16 5M3 23h18',
 LinkedIn:'M3 9h4v12H3zM3 3h4v3H3zM11 21V9h4v2c2-4 7-3 7 3v7h-4v-7q-1-3-3 0v7z'
}
function logo(label,x,y,size,color){
  const slug=({Email:'gmail','Next.js':'nextdotjs','Node.js':'nodedotjs'})[label]??label.toLowerCase().replaceAll(' ','')
  const path=icons['si'+slug[0].toUpperCase()+slug.slice(1)]?.path
  return `<path transform="translate(${x} ${y}) scale(${size/24})" ${path?'fill="'+color+'"':'fill="none" stroke="'+color+'" stroke-width="1.6" stroke-linejoin="round"'} d="${path||lineIcons[label]||'M3 3H21V21H3ZM8 8L4 12L8 16M16 8L20 12L16 16'}"/>`
}
const headerCSS=`
.a{transform-box:fill-box;transform-origin:center;animation:pop 12s ease-in-out infinite both;animation-delay:calc(var(--d)*1ms - 10680ms)}
.lit{animation-name:lit}
@keyframes pop{0%,82%,100%{opacity:1;transform:scale(1)}87%,89%{opacity:0;transform:scale(.2)}92%{opacity:1;transform:scale(1)}}
@keyframes lit{0%,82%,100%{opacity:1}87%,89%{opacity:0}93%{opacity:1;filter:brightness(1)}96%{filter:brightness(1.8)}}
@media(prefers-reduced-motion:reduce){.a{animation:none}}
`
const anim=(d,type='')=>`class="a ${type}" style="--d:${Math.round(d)}"`
const box=(x,y,w,h,fill,r=4,attrs='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${attrs}/>`
const sq=(x,y,s,f,d,type)=>box(x,y,s,s,f,Math.min(s*.19,5),d==null?'':anim(d,type))
const rows=[],fontCache=new Map()
fs.mkdirSync('cards',{recursive:true})
for(const theme of ['light','dark']){
  const dark=theme==='dark'
  const [bg,border,ink,muted,empty,low,mid,red,high]=dark?
    ['#140A0B','#2E1A1C','#FBF3EC','#A98F8B','#24100F','#5A0D12','#9A1218','#E1141A','#FF5A5E']:
    ['#FBF3EC','#EAD3CC','#1E0B0C','#7A5E5A','#F1E2DD','#F7C6BF','#F08A80','#E1141A','#9A0B10']
  const palette=[empty,low,mid,red,high]
  const text=(x,y,s,size=24,color=ink,anchor='start',max=1280)=>
    `<text x="${x}" y="${y}" font-size="${Math.min(size,max/(String(s).length*.61))}" fill="${color}" text-anchor="${anchor}">${esc(s)}</text>`
  const title=(s,w=1280,stat=false)=>seq(4,i=>sq(34+i%2*13,32+Math.floor(i/2)*13,10,palette[i+1]))+text(76,55,s,30)+
    (sample&&stat?text(w-32,53,'Sample data',19,muted,'end'):'')
  async function card(id,w,h,body,alt,url){
    const chars=[...new Set([...body.matchAll(/<text [^>]*>(.*?)<\/text>/g)].map(m=>m[1]).join('').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&amp;','&'))].sort().join('')
    if(!fontCache.has(chars))fontCache.set(chars,(await subset(font,chars,{targetFormat:'truetype'})).toString('base64'))
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><title>${esc(alt)}</title>
<style>@font-face{font-family:JB;src:url(data:font/ttf;base64,${fontCache.get(chars)}) format('truetype')}text{font-family:JB,monospace;font-variant-ligatures:none}${id==='header'?headerCSS:''}</style>
${box(1,1,w-2,h-2,bg,22,'stroke="'+border+'" stroke-width="2"')}${body}</svg>`
    fs.writeFileSync('cards/'+id+'-'+theme+'.svg',svg)
    if(!dark){
      if(w===1280||!rows.length||rows.at(-1).length===rows.at(-1)[0].count) rows.push([])
      rows.at(-1).push({id,alt,url,count:w===1280?1:w===630?2:4})
    }
  }
  // Lift the shadows in dark mode without reversing the face's lighting.
  const shades=dark?['#490C16','#78121D','#AD131E','#E52428','#FF615B','#FF9383','#FFC7B3']:
    ['#380813','#680D18','#9A1019','#D5131E','#F0534D','#FA8979','#FFB8A8']
  const portrait=await portraitLayer(shades,empty)
  const letters=[...c.name.toUpperCase()],cols=letters.length*6-1,step=Math.min(24,770/cols)
  const name=seq(cols*9,i=>{
    const x=i%cols,y=Math.floor(i/cols),row=alphabet[letters[Math.floor(x/6)]]?.slice((y-1)*2,y*2)
    const on=y>0&&y<8&&x%6<5&&(parseInt(row,16)&(16>>(x%6)))
    const a=459+x*step,b=34+y*step
    return sq(a,b,step*.86,parseInt(hash(String(i)),16)%9<2?low:empty)+
      (on?sq(a,b,step*.86,y===7?high:red,220+x*1100/cols,'lit'):'')
  })
  await card('header',1280,420,portrait+name+text(458,306,c.fullName,39)+text(460,358,c.role,28,muted)+
    sq(794,338,16,red,940)+text(830,358,c.location,28,muted),[c.name,c.fullName,c.role,c.location].join(' · '))
  const log=c.about.map(([date,msg],i)=>{
    const y=113+i*56,head=i?'':'(HEAD -> '+c.branch+') '
    return sq(38,y-18,18,i?mid:red)+text(79,y,hash(msg),23,high)+
      text(211,y,head,23,high)+text(211+head.length*13.8,y,msg,23,ink,'start',865-head.length*13.8)+text(1240,y,date,23,muted,'end')
  }).join('')
  await card('about',1280,98+c.about.length*56,title('git log --graph')+box(45,104,4,56*(c.about.length-1),mid,1)+log,c.about.map(r=>r.join(' ')).join('. '))
  await card('stack',1280,98+154*Math.ceil(c.stack.length/8),title('Tech stack')+c.stack.map((label,i)=>{
    const x=34+i%8*153,y=86+Math.floor(i/8)*154
    return box(x,y,139,139,empty,14)+logo(label,x+42,y+21,55,high)+text(x+69.5,y+114,label,21,ink,'middle',126)
  }).join(''),c.stack.join(', '))
  const stats={Commits:data.commits,PRs:data.prs,Issues:data.issues,Stars:data.stars,Repos:data.repos}
  const max=Math.log1p(Math.max(1,...Object.values(stats)))
  const note=sample?'Sample data. ':''
  await card('stats',630,398,title('GitHub stats',630,true)+Object.entries(stats).map(([label,v],i)=>{
    const n=Math.ceil(9*Math.log1p(v)/max),x=81+i*117
    return seq(n,j=>seq(3,k=>sq(x-34+k*24,295-j*23,20,palette[4-Math.floor(j/3)])))+
      text(x,300-n*23,v,27,ink,'middle',106)+text(x,358,label,21,muted,'middle')
  }).join(''),note+Object.entries(stats).map(r=>r.join(' ')).join(', '))
  const colors=[red,high,mid,dark?'#ffa697':'#570d19',muted,low]
  const cells=langs.flatMap((l,i)=>Array(l.count).fill(colors[i]))
  await card('languages',630,398,title('Languages',630,true)+seq(100,i=>sq(34+i%10*28,89+Math.floor(i/10)*28,24,cells[i]||empty))+
    (langs.length?langs.map(({name,count},i)=>{
      const y=123+i*44
      return sq(341,y-17,18,colors[i])+text(373,y,name,21,ink,'start',157)+text(599,y,count+'%',21,muted,'end')
    }).join(''):text(340,225,'No language data',21)),note+('Languages by bytes. '+langs.map(l=>l.name+' '+l.count+'%').join(', ')))
  const days=data.days, start=new Date(days[0].date).getUTCDay(),pitch=Math.min(16,850/Math.ceil((days.length+start)/7))
  const range=a=>a.length?a[0]+(a.length>1?' - '+a.at(-1):''):'No active days'
  const heat=days.map(({date,contributionCount:v,contributionLevel},i)=>{
    const col=Math.floor((i+start)/7),x=34+col*pitch,y=123+(i+start)%7*16
    const level=['NONE','FIRST_QUARTILE','SECOND_QUARTILE','THIRD_QUARTILE','FOURTH_QUARTILE'].indexOf(contributionLevel)
    return sq(x,y,13,palette[level<0?v:level])+
      (longest.includes(date)?sq(x,y,13,dark?'#ffbdac':'#62040c'):'')+
      (date.endsWith('-01')&&col<51?text(x,106,new Date(date).toLocaleString('en',{month:'short',timeZone:'UTC'}),17,muted):'')
  }).join('')
  const metrics=[['Contributions',data.total,days[0].date+' - '+days.at(-1).date],['Current streak',run.length,range(run)],['Longest streak',longest.length,range(longest)]]
  await card('streak',1280,300,title('Contribution streak',1280,true)+heat+
    text(34,268,'Less',17,muted)+seq(5,i=>sq(92+i*19,254,15,palette[i]))+text(198,268,'More',17,muted)+
    metrics.map(([label,v,date],i)=>text(918,86+i*75,label,21)+text(1244,86+i*75,v,26,high,'end')+text(918,113+i*75,date,19,muted)).join(''),
    note+metrics.map(m=>m.join(' ')).join('. '))
  await card('projects',1280,86,title('Projects')+seq(12,i=>sq(950+i*25,34,18,palette[Math.floor(i/3)+1])),'Projects')
  for(const [i,[label,url,desc,language,color,tags]] of c.projects.entries()){
    const lines=['']
    for(const word of desc.split(' ')){
      if(lines.at(-1).length+word.length>38)lines.push('')
      lines[lines.length-1]=(lines.at(-1)+' '+word).trim()
    }
    let pos=597
    const chips=tags.slice().reverse().map(t=>{
      const w=t.length*11.4+26
      pos-=w
      const chip=box(pos,188,w,38,empty,7)+text(pos+w/2,214,t,19,high,'middle')
      pos-=10
      return chip
    }).join('')
    await card('project-'+i,630,254,text(32,56,label,31,ink,'start',510)+
      seq(7,j=>sq(561+[0,1,2,2,2,1,0][j]*11,30+[0,0,0,1,2,1,2][j]*11,9,red))+
      lines.map((s,j)=>text(32,106+j*30,s,23,muted)).join('')+
      `<circle cx="43" cy="207" r="9" fill="${color}"/>`+text(65,215,language,21)+chips,label+'. '+desc+' '+language,url)
  }
  for(const [i,[label,url]] of c.links.entries()){
    await card('link-'+i,300,94,logo(label,35,27,40,high)+text(96,56,label,26)+sq(260,41,12,red),label,url)
  }
  await card('footer',1280,108,text(34,63,'$ git push origin '+c.branch,25)+seq(22,i=>sq(430+i*21,46,16,palette[2+Math.floor(i/8)]))+
    text(1243,63,'Everything up-to-date',24,high,'end'),'git push origin '+c.branch+' — Everything up-to-date')
}
function layout(theme){
  return rows.map(row=>'<p align="center">\n'+row.map(({id,alt,url,count})=>{
    const width={1:100,2:49,4:23}[count]
    const src=(theme?'cards/':'profile/cards/')+id+'-'
    const picture=`<picture>${theme?'':'<source media="(prefers-color-scheme: dark)" srcset="'+src+'dark.svg">'}<img width="${width}%" src="${src}${theme||'light'}.svg" alt="${esc(alt)}"></picture>`
    return url?`<a href="${esc(url)}">${picture}</a>`:picture
  }).join(' ')+'\n</p>').join('\n\n')
}
fs.writeFileSync('../README.md',layout()+'\n')
fs.writeFileSync('preview.html',`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.fullName)} · README preview</title>
<style>body{margin:0;font:16px system-ui}section{padding:24px 3%}main{max-width:896px;margin:auto}p{display:flex;justify-content:space-between;margin:0 0 14px}p>*{flex:auto;display:block}p>*:only-child{width:100%}p>*:nth-last-child(2):first-child,p>*:nth-last-child(2):first-child~*{flex:0 0 49%}p>a:has(~a~a~a),p>a:has(~a~a~a)~a{flex:0 0 23%}img{width:100%;display:block}a{color:inherit}nav{display:flex;justify-content:space-between;margin-bottom:20px}#dark{background:#0d1117;color:white}</style>
${['light','dark'].map((t,i)=>`<section id="${t}"><main><nav><strong>${i?'Dark':'Light'} theme</strong><a href="#${i?'light':'dark'}">View ${i?'light':'dark'} theme</a></nav>${layout(t)}</main></section>`).join('')}`)
