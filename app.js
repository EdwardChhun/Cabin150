import CM from './editor.js'
async function init(){
const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)]
const paths={list:'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',run:'M6 4l13 8-13 8Z',send:'M12 16V3m-6 6 6-6 6 6M4 15v5h16v-5',settings:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 4v4h4V4ZM13 10v4h4v-4ZM7 16v4h4v-4Z',doc:'M5 3h10l4 4v14H5ZM9 11h6m-6 4h6',notes:'M14 5l5 5M4 20l5-1L22 6l-5-5L4 14Z',history:'M3 4v6h6M4 10a8 8 0 1 1 1 7M12 7v5l3 2',reset:'M4 11a8 8 0 1 1 1 6M4 4v7h6',wide:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',test:'M4 4h16v16H4Zm4 8 3 3 5-6',terminal:'M4 6l6 6-6 6m9 0h7',close:'M5 5l14 14M19 5 5 19',code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 3l-4 18',star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z'}
function icon(name,fill='none'){return '<svg width="16" height="16" viewBox="0 0 24 24" fill="'+fill+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'}
all('[data-icon]').forEach(b=>{b.innerHTML=icon(b.dataset.icon)+b.innerHTML;b.setAttribute('aria-label',b.textContent||b.title||b.dataset.icon)})
const bank=await (await fetch('/bank')).json()
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const fmt=x=>JSON.stringify(x), clone=x=>JSON.parse(fmt(x)), key='cabin150-v1'
let db=JSON.parse(localStorage.getItem(key)||'{"items":{}}'),p,state,cases,ci,loading=false,filter='All',active,busy=false
function save(){
 try{localStorage.setItem(key,fmt(db));$('save').textContent='Saved locally'}
 catch{$('save').textContent='Save failed • export a backup'}
}
function comments(cm){
 let a=cm.getCursor('from'),b=cm.getCursor('to'),end=b.line-(b.ch===0&&b.line>a.line?1:0)
 let lines=[]
 for(let i=a.line;i<=end;i++)lines.push(cm.getLine(i))
 let remove=lines.every(s=>!s.trim()||/^\s*#/.test(s))
 cm.replaceRange(lines.map(s=>remove?s.replace(/^(\s*)# ?/,'$1'):s.replace(/^(\s*)/,'$1# ')).join('\n'),{line:a.line,ch:0},{line:end,ch:cm.getLine(end).length})
}
function backspaceIndent(c){
 const pos=c.getCursor()
 if(c.somethingSelected()||c.listSelections().length!==1||!pos.ch)return CM.Pass
 const prefix=c.getLine(pos.line).slice(0,pos.ch)
 if(!/^[ \t]+$/.test(prefix))return CM.Pass
 const unit=c.getOption('indentUnit')
 const spaces=prefix.length-prefix.lastIndexOf('\t')-1
 const count=spaces ? (spaces-1)%unit+1 : 1
 c.replaceRange('',{line:pos.line,ch:pos.ch-count},pos,'+delete')
}
const cm=CM($('editor'),{mode:'python',theme:'cabin',indentUnit:4,tabSize:4,lineNumbers:true,matchBrackets:true,autoCloseBrackets:false,extraKeys:{Backspace:backspaceIndent,Tab:c=>c.somethingSelected()?c.indentSelection('add'):c.replaceSelection(' '.repeat(4-c.getCursor().ch%4)),'Shift-Tab':c=>c.indentSelection('subtract'),'Cmd-/':comments,'Ctrl-/':comments}})
cm.on('cursorActivity',()=>{
 let a=cm.getCursor()
 $('cursor').textContent='Ln '+(a.line+1)+', Col '+(a.ch+1)
 if(active)cm.removeLineClass(active,'background','activeLine')
 active=cm.addLineClass(a.line,'background','activeLine')
})
cm.on('change',()=>{if(!loading){state.code=cm.getValue();save()}})
new ResizeObserver(()=>cm.refresh()).observe($('editor'))
$('memo').oninput=()=>{state.notes=$('memo').value;save()}
function select(group,name){
 all('[data-'+group+']').forEach(b=>{let on=b.dataset[group]===name;$(b.dataset[group]).hidden=!on;b.classList.toggle('on',on)})
 if(group==='pane')$('workspace').classList.remove('fold')
}
for(let group of ['page','pane'])all('[data-'+group+']').forEach(b=>b.onclick=()=>select(group,b.dataset[group]))
function progress(){
 let n=bank.filter(q=>db.items[q.id]?.done).length
 $('progress').innerHTML='<span class="ring" style="--pct:'+n/1.5+'%"></span>'+n+' / 150'
 $('solved').textContent=state.done?'✓ Solved':''
}
function contract(q){
 let i=q.id
 if(q.names[0]==='calls')return 'Each row contains a method name followed by arguments. The first constructs your class. Return values are collected automatically. null represents None.'
 if(i>=34&&i<=44&&i!==39&&i!==41)return (i===37?'Output shows the modified list. ':'')+'Lists are displayed as arrays. Your code receives ListNode(val=0, next=None) objects. An empty head is None.'
 if(i>=45&&i<=59)return 'Trees use level-order arrays with null for missing children. TreeNode(val=0, left=None, right=None) is provided. Empty trees are None.'
 if(i===39)return 'Node(x, next=None, random=None) is provided.'
 if(i===82)return 'Node(val=0, neighbors=None) is provided.'
 if([37,83,86,136,138].includes(i))return 'The output shows the modified first argument.'
 return ''
}
function show(q){
 p=q;db.last=q.id;state=db.items[q.id]||(db.items[q.id]={});save()
 let idx=bank.indexOf(p)+1
 document.title=p.title+' · Cabin 150'
 $('filename').innerHTML=icon('code')+p.method.replace(/[A-Z]/g,x=>'_'+x.toLowerCase())+'.py'
 $('desc').innerHTML='<div class="row"><span class="eyebrow">'+esc(p.topic)+' &nbsp; / &nbsp; '+String(idx).padStart(3,'0')+' of 150</span><span class="fill"></span><button title="Star problem" id="star"></button></div><h1>'+esc(p.title)+'</h1><div class="row"><span class="pill '+p.level+'">'+p.level+'</span><span class="pill">'+p.count+' test cases</span><span id="solved" class="pass"></span></div><p>'+esc(p.desc)+'</p>'+(contract(p)?'<p class="muted">'+esc(contract(p))+'</p>':'')+p.tests.map(([a,b],j)=>'<h3>Example '+(j+1)+'</h3><pre><span>Input   </span>'+a.map((x,k)=>p.names[k]+' = '+esc(fmt(x))).join('\n        ')+'\n<span>Output  </span>'+esc(fmt(b))+'</pre>').join('')+'<details><summary>Hint</summary><p>'+esc(p.hint)+'</p></details><details><summary>Python environment</summary><p>Use the starter signature. Inputs and outputs are displayed as JSON. true, false and null correspond to True, False and None. Common names from typing, collections, heapq, functools, itertools and bisect are available. Standard library imports work offline.</p><p>Run checks the visible cases. Submit checks the built-in suite, stopping at the first failure. The five-second limit covers the entire batch. Complexity goals are for self-review.</p></details>'
 function star(){$('star').innerHTML=icon('star',state.star?'currentColor':'none');$('star').classList.toggle('star',!!state.star)}
 $('star').onclick=()=>{state.star=!state.star;star();save()}
 star();progress()
 loading=true;cm.setValue(state.code??p.starter);cm.clearHistory();if(!state.code)cm.setSelection({line:2,ch:8},{line:2,ch:12});else cm.setCursor({line:2,ch:8});cm.scrollTo(0,0);loading=false
 $('memo').value=state.notes||''
 historyView();select('page','desc');$('desc').scrollTop=0
 cases=clone(p.tests).map(([a,b])=>[a.map(fmt),fmt(b)]);ci=0;testView();select('pane','tests')
 $('results').textContent='Run your code to see results.'
 $('drawer').close()
}
function historyView(){
 $('history').innerHTML='<h2>Submissions</h2>'+((state.history||[]).map((h,i)=>'<details><summary class="'+(h.ok?'pass':'fail')+'">'+(h.ok?'Accepted':'Attempt')+' · '+new Date(h.at).toLocaleString()+'</summary><pre>'+esc(h.code)+'</pre><button data-restore="'+i+'">Restore code</button></details>').join('')||'<p>Your last ten submissions will appear here.</p>')
 all('[data-restore]').forEach(b=>b.onclick=()=>{if(confirm('Replace your current code?'))cm.setValue(state.history[b.dataset.restore].code)})
}
function testView(){
 let [args,expected]=cases[ci]
 $('tests').innerHTML='<div class="cases">'+cases.map((_,j)=>'<button data-case="'+j+'" class="'+(ci===j?'active':'')+'">Case '+(j+1)+'</button>').join('')+'<button id="add" title="Add custom case">＋</button><span class="fill"></span><button id="remove">'+(ci<2?'Reset':'Remove')+'</button></div>'+[...p.names,'Expected output (optional)'].map((s,i)=>'<label class="muted">'+s+'<textarea rows="1" spellcheck="false" class="caseInput" placeholder="JSON">'+esc(i===args.length?expected:args[i])+'</textarea></label>').join('')+'<small>Enter JSON. Clear expected output to inspect your result without grading.</small>'
 all('.caseInput').forEach((el,i)=>{el.oninput=()=>{if(i===args.length)cases[ci][1]=el.value;else args[i]=el.value}})
 all('[data-case]').forEach(b=>b.onclick=()=>{ci=+b.dataset.case;testView()})
 $('add').onclick=()=>{cases.push([args.slice(),'']);ci=cases.length-1;testView()}
 $('remove').onclick=()=>{if(ci<2)cases[ci]=[p.tests[ci][0].map(fmt),fmt(p.tests[ci][1])];else{cases.splice(ci,1);ci--}testView()}
 $('tests').scrollTop=0
}
function renderResults(data,submit){
 let {rows,total}=data
 let failed=rows.findIndex(r=>r.ok===false),ok=failed<0&&rows.every(r=>r.ok)
 let heading=failed>=0?(rows[failed].error?'Runtime error':'Wrong answer'):ok?(submit?'Accepted':'Cases passed'):'Run complete'
 let root=$('results')
 root.innerHTML='<div class="row"><h2 class="'+(failed>=0?'fail':'pass')+'">'+heading+'</h2><small>'+rows.filter(r=>r.ok).length+' / '+total+' passed</small></div><div class="cases">'+rows.map((r,j)=>'<button data-result="'+j+'"><span class="'+(r.ok?'pass':'fail')+'">'+(r.ok===null?'–':r.ok?'✓':'×')+'</span>Case '+(j+1)+'</button>').join('')+'</div><div id="detail"></div>'
 function detail(j){
  let r=rows[j], [args,expected]=r.case
  all('[data-result]').forEach(b=>b.classList.toggle('active',+b.dataset.result===j))
  $('detail').innerHTML=(r.error?'<pre class="fail">'+esc(r.error)+'</pre>':'')+['Input','Output','Expected','Stdout'].map((k,i)=>{
   let v=[args.map((x,n)=>p.names[n]+' = '+fmt(x)).join('\n'),fmt(r.actual),fmt(expected),r.log][i]
   return v?'<small>'+k+'</small><pre>'+esc(v)+'</pre>':''
  }).join('')+(r.ms!=null?'<small>'+r.ms+' ms including input conversion</small>':'')
 }
 all('[data-result]').forEach(b=>b.onclick=()=>detail(+b.dataset.result));detail(Math.max(0,failed));root.scrollTop=0
 return ok
}
async function execute(submit){
 if(busy)return
 let code=cm.getValue(),q=p,st=state,inputs=[]
 select('pane','results')
 if(!submit)for(let [args,expected] of cases){
  try{let c=[args.map(x=>JSON.parse(x))];if(expected.trim())c.push(JSON.parse(expected));inputs.push(c)}
  catch{$('results').textContent='Case '+(inputs.length+1)+' needs valid JSON. Use double quotes for strings.';return}
 }
 busy=$('run').disabled=$('submit').disabled=true
 $('results').textContent='Running Python locally…'
 try{
 let r=await fetch('/run',{method:'POST',headers:{'Content-Type':'application/json','X-Cabin':'practice'},body:fmt({id:q.id,mode:submit?'submit':'run',code,cases:inputs})})
 if(!r.ok)throw Error('Request failed ('+r.status+'). Check code and case size.')
 let data=await r.json()
 let ok=!!data.rows&&data.rows.length===data.total&&data.rows.every(r=>r.ok)
 if(submit){
  if(ok)st.done=true
  st.history=[{at:Date.now(),ok,code},...(st.history||[])].slice(0,10);save();progress();historyView()
 }
 if(q===p){
  if(data.error)$('results').innerHTML='<pre class="fail">'+esc(data.error)+'</pre>'
  else renderResults(data,submit)
 }
 }catch(e){$('results').textContent=e.message+' • Check that start.py is still running.'}
 finally{busy=$('run').disabled=$('submit').disabled=false}
}
$('run').onclick=()=>execute(false);$('submit').onclick=()=>execute(true)
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'&&!document.querySelector('dialog[open]')){e.preventDefault();execute(e.shiftKey)}})
$('undo').onclick=()=>{if(confirm('Reset to starter code?'))cm.setValue(p.starter)}
$('wide').onclick=()=>document.querySelector('main').classList.toggle('focus')
$('collapse').onclick=()=>$('workspace').classList.toggle('fold')
function filtered(){
 return bank.filter((q,i)=>{
 let x=db.items[q.id]||{},l=$('level').value
 return (l==='All levels'||l.includes(q.level))&&({'All':true,'Unsolved':!x.done,'Solved':x.done,'Starred':x.star,'Started':!!x.code&&!x.done})[filter]&&((i+1)+' '+q.title+' '+q.topic).toLowerCase().includes($('search').value.toLowerCase().trim())
 })
}
function catalog(){
 let rows=filtered()
 $('filters').innerHTML=['All','Unsolved','Started','Solved','Starred'].map(f=>'<button class="'+(f===filter?'active':'')+'">'+f+'</button>').join('')
 all('#filters button').forEach(b=>b.onclick=()=>{filter=b.textContent;catalog()})
 $('catalog').innerHTML=[...new Set(rows.map(q=>q.topic))].map(topic=>{
 let a=rows.filter(q=>q.topic===topic),group=bank.filter(q=>q.topic===topic)
 return '<details '+(topic===p.topic||rows.length<50||$('search').value?'open':'')+'><summary>'+esc(topic)+'<small>'+group.filter(q=>db.items[q.id]?.done).length+' / '+group.length+'</small></summary>'+a.map(q=>'<button data-id="'+q.id+'" class="'+(q===p?'active':'')+'"><span class="pass">'+(db.items[q.id]?.done?'✓':'○')+'</span>'+(bank.indexOf(q)+1)+'. '+esc(q.title)+(db.items[q.id]?.star?' ★':'')+'<span class="fill"></span><span class="'+q.level+'">'+q.level+'</span></button>').join('')+'</details>'
 }).join('')||'<p>No problems match these filters.</p>'
 all('[data-id]').forEach(b=>b.onclick=()=>show(bank.find(q=>q.id===+b.dataset.id)))
}
$('level').value=db.level||'All levels'
$('search').oninput=catalog
$('level').onchange=()=>{db.level=$('level').value;save();catalog()}
$('list').onclick=$('progress').onclick=()=>{catalog();$('drawer').showModal();$('search').focus();$('catalog').querySelector('.active')?.scrollIntoView({block:'nearest'})}
function move(d){
 let a=filtered(),i=bank.indexOf(p)
 if(!a.length)return $('list').click()
 for(let j=1;j<=150;j++){let q=bank[(i+j*d+150)%150];if(a.includes(q))return show(q)}
}
$('next').onclick=()=>move(1);$('prev').onclick=()=>move(-1)
$('settings').onclick=()=>$('prefs').showModal()
all('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close())
function font(){document.documentElement.style.setProperty('--size',$('size').value+'px');cm.refresh()}
$('size').value=db.size||15;font()
$('size').onchange=()=>{db.size=$('size').value=Math.max(11,Math.min(26,+$('size').value));font();save()}
$('export').onclick=()=>{
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([fmt(db)],{type:'application/json'}));a.download='Cabin-150-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('import').onclick=()=>$('upload').click()
$('upload').onchange=async e=>{
 try{let next=JSON.parse(await e.target.files[0].text())
 if(!next.items||!bank.some(q=>q.id===next.last))throw Error()
 if(confirm('Replace local progress and code with this backup?')){localStorage.setItem(key,fmt(next));location.reload()}}
 catch{alert('Cannot import this backup. Check file and available browser storage.')}
}
for(let id of ['vertical','horizontal']){
 let el=$(id)
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);document.body.style.userSelect='none'}
 el.onlostpointercapture=()=>document.body.style.userSelect=''
 el.onpointermove=e=>{
 if(!el.hasPointerCapture(e.pointerId))return
 let rect=el.parentElement.getBoundingClientRect(),v=id==='vertical'
 document.documentElement.style.setProperty(v?'--left':'--bottom',Math.min(67,Math.max(v?28:15,100*(v?(e.clientX-rect.left)/rect.width:(rect.bottom-e.clientY)/rect.height)))+'%')
 }
}
show(bank.find(q=>q.id===db.last)||bank[0])
}
init().catch(e=>{document.body.textContent="Could not load Cabin. "+e.message;console.error(e)})
