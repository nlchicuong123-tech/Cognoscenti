// Local extraction from the rendered sheet. The sheet has a flat background.
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const image = await loadImage('assets/characters/_raw/teacher-collection/sheet-300dpi.png');
const { width: w, height: h } = image;
const canvas = createCanvas(w, h), ctx = canvas.getContext('2d');
ctx.drawImage(image, 0, 0);
const pixels = ctx.getImageData(0, 0, w, h);
const data = pixels.data, mask = new Uint8Array(w*h), queue = new Int32Array(w*h);
// Remove the flat backdrop by color, preserving white clothing and eyes.
for (let i=0; i<mask.length; i++) {
  const p=i*4;
  const background = Math.max(Math.abs(data[p]-241), Math.abs(data[p+1]-227), Math.abs(data[p+2]-221)) <= 8;
  mask[i] = !background && Math.floor(i/w)<1883 ? 1 : 0; // exclude shared baseline
}
const figures=[];
for(let i=0;i<mask.length;i++) {
  if(mask[i]!==1) continue;
  let head=0,tail=1; queue[0]=i; mask[i]=2;
  let left=w,right=0,top=h,bottom=0;
  while(head<tail) {
    const n=queue[head++], x=n%w, y=Math.floor(n/w);
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    for(const m of [x>0?n-1:-1,x<w-1?n+1:-1,y>0?n-w:-1,y<h-1?n+w:-1]) {
      if(m>=0 && mask[m]===1) {mask[m]=2;queue[tail++]=m;}
    }
  }
  if(tail>=1000) {
    const members=Array.from(queue.subarray(0,tail));
    figures.push({left,top,right,bottom,size:tail,members});
  }
}
figures.sort((a,b)=>a.left-b.left);
console.log('Figure bounds:', figures.map(({left,top,right,bottom,size})=>({left,top,right,bottom,size})));
const figure=figures[0];
if(!figure || figure.size<10000) throw Error('No complete teacher detected');
// A 3×3 elliptical opening removes isolated one-pixel protrusions.
const foreground = new Uint8Array(w*h);
for (const n of figure.members) foreground[n]=1;
const eroded = new Uint8Array(w*h);
for (const n of figure.members) {
  if (n>=w && n<w*(h-1) && n%w>0 && n%w<w-1 &&
      foreground[n-1] && foreground[n+1] && foreground[n-w] && foreground[n+w]) eroded[n]=1;
}
const opened = new Uint8Array(w*h);
for (const n of figure.members) if (eroded[n]) {
  opened[n]=opened[n-1]=opened[n+1]=opened[n-w]=opened[n+w]=1;
}
const out=createCanvas(figure.right-figure.left+1,figure.bottom-figure.top+1);
const outCtx=out.getContext('2d'), output=outCtx.createImageData(out.width,out.height);
for(const n of figure.members) {
  if (!opened[n]) continue;
  const x=n%w-figure.left, y=Math.floor(n/w)-figure.top;
  output.data.set(data.subarray(n*4,n*4+4),(y*out.width+x)*4);
}
outCtx.putImageData(output,0,0);
await writeFile('frontend/public/assets/characters/instructor-idle.png',out.toBuffer('image/png'));
console.log('Saved instructor-idle.png',out.width,out.height);
