// QR Code em SVG, modo byte, correção M, versões 1 a 6 (até 106 bytes). Sem dependências.
const specs=[[16,10,1],[28,16,1],[44,26,1],[32,18,2],[43,24,2],[27,16,4]]
const exp=[],log=[];for(let i=0,x=1;i<255;i++){exp[i]=x;log[x]=i;x<<=1;if(x>255)x^=285}
const mul=(a,b)=>a&&b?exp[(log[a]+log[b])%255]:0
function parity(data,n){
 let gen=[1]
 for(let i=0;i<n;i++){const next=Array(gen.length+1).fill(0);gen.forEach((g,j)=>{next[j]^=g;next[j+1]^=mul(g,exp[i])});gen=next}
 const rest=[...data,...Array(n).fill(0)]
 for(let i=0;i<data.length;i++){const k=rest[i];if(k)gen.forEach((g,j)=>{rest[i+j]^=mul(g,k)})}
 return rest.slice(data.length)
}
const masks=[(r,c)=>(r+c)%2,r=>r%2,(r,c)=>c%3,(r,c)=>(r+c)%3,(r,c)=>(Math.floor(r/2)+Math.floor(c/3))%2,(r,c)=>r*c%2+r*c%3,(r,c)=>(r*c%2+r*c%3)%2,(r,c)=>((r+c)%2+r*c%3)%2]
export function matrix(text){
 const bytes=[...Buffer.from(text)],v=specs.findIndex(([d,,n])=>bytes.length<=d*n-2)+1
 if(!v)throw Error('Texto longo demais para o QR.')
 const [size,ec,blocks]=specs[v-1],total=size*blocks
 let bits='0100'+bytes.length.toString(2).padStart(8,'0')+bytes.map(b=>b.toString(2).padStart(8,'0')).join('')
 bits=bits.padEnd(Math.min(bits.length+4,total*8),'0');bits=bits.padEnd(Math.ceil(bits.length/8)*8,'0')
 const data=bits.match(/.{8}/g).map(b=>parseInt(b,2));for(let i=0;data.length<total;i++)data.push(i%2?17:236)
 const parts=Array.from({length:blocks},(_,i)=>data.slice(i*size,i*size+size)),checks=parts.map(p=>parity(p,ec)),out=[]
 for(let i=0;i<size;i++)parts.forEach(p=>out.push(p[i]))
 for(let i=0;i<ec;i++)checks.forEach(p=>out.push(p[i]))
 const stream=out.map(b=>b.toString(2).padStart(8,'0')).join('')
 const n=17+4*v,grid=Array.from({length:n},()=>Array(n).fill(null)),set=(r,c,x)=>{if(r>=0&&c>=0&&r<n&&c<n)grid[r][c]=x}
 for(const [y,x] of [[0,0],[0,n-7],[n-7,0]])for(let r=-1;r<8;r++)for(let c=-1;c<8;c++){const d=Math.max(Math.abs(r-3),Math.abs(c-3));set(y+r,x+c,d===4||d===2?0:1)}
 for(let i=8;i<n-8;i++)grid[6][i]=grid[i][6]=1-i%2
 if(v>1)for(let r=-2;r<3;r++)for(let c=-2;c<3;c++)grid[n-7+r][n-7+c]=Math.max(Math.abs(r),Math.abs(c))===1?0:1
 const format=(g,m)=>{
  let rest=m<<10;for(let i=14;i>=10;i--)if(rest>>i&1)rest^=1335<<(i-10)
  const f=(m<<10|rest)^21522
  for(let i=0;i<15;i++){
   const b=f>>i&1
   if(i<6)g[i][8]=b;else if(i<8)g[i+1][8]=b;else g[n-15+i][8]=b
   if(i<8)g[8][n-1-i]=b;else if(i===8)g[8][7]=b;else g[8][14-i]=b
  }
  g[n-8][8]=1
 }
 format(grid,0)
 const cells=[];for(let c=n-1,up=true;c>0;c-=2,up=!up){if(c===6)c--;for(let i=0;i<n;i++)for(const x of [c,c-1]){const r=up?n-1-i:i;if(grid[r][x]===null)cells.push([r,x])}}
 const score=g=>{
  let s=0
  for(const lines of [g,g[0].map((_,i)=>g.map(r=>r[i]))])for(const l of lines)for(const run of l.join('').match(/0+|1+/g))if(run.length>4)s+=run.length-2
  for(let r=1;r<n;r++)for(let c=1;c<n;c++)if(g[r][c]===g[r-1][c]&&g[r][c]===g[r][c-1]&&g[r][c]===g[r-1][c-1])s+=3
  return s
 }
 return masks.map((f,m)=>{const g=grid.map(r=>[...r]);cells.forEach(([r,c],i)=>{g[r][c]=Number(stream[i]||0)^(f(r,c)===0?1:0)});format(g,m);return g}).sort((a,b)=>score(a)-score(b))[0]
}
export function qr(text){
 const g=matrix(text),n=g.length+8
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="1024" height="1024" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path d="${g.flatMap((l,r)=>l.map((x,c)=>x?`M${c+4} ${r+4}h1v1h-1z`:'')).join('')}"/></svg>`
}
