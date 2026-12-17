const labels = {active:"진행 중", finish:"완료", quit:"포기"};
const priority = {높음:0, 보통:1, 낮음:2};
const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const fmt = day => day.replaceAll("-", ".");

export function milestones(goal) {
  const steps = goal.steps.filter(x => x?.id);
  const done = steps.filter(x => x.done).length;
  const current = goal.state === "active" ? steps.findIndex(x => !x.done) : -1;
  const percent = steps.length ? Math.round(100*done/steps.length) : 0;
  return {steps,done,current,percent};
}

export function mountRoadmap({by,esc,read}) {
  const root=by("roadmap"), list=by("mapGoals"), detail=by("mapDetail"),
    filter=by("goalFilter"), notice=by("mapNotice"), key="notionary.roadmap.goal";
  let selected, previous, signature;
  try { selected=localStorage.getItem(key); } catch {}
  function card(step, next) {
    const note=step?.hold ? "보류 사유 · "+step.hold : "";
    return `<div class="milestoneCard">
      <div>${icon(next?"flag":"target")} ${next?"다음 마일스톤":"현재 단계"}</div>
      ${step ? `<strong>${esc(step.title)}</strong> <small>${step.done?"완료":next?"예정":"진행 중"}</small>
      ${note?`<p>${esc(note)}</p>`:""}` : "<p>해당 없음</p>"}</div>`;
  }
  function render() {
    if(root.hidden) return;
    const {goals,message}=read();
    notice.hidden=!message;
    notice.textContent=message;
    const sorted=goals.filter(g=>!filter.value||g.state===filter.value)
      .sort((a,b)=>(priority[a.priority]??1)-(priority[b.priority]??1));
    const g=sorted.find(x=>x.id===selected)||sorted[0];
    if(g) selected=g.id;
    const sig=JSON.stringify([sorted,selected,filter.value,!goals.length&&message]);
    if(sig===signature)return;
    signature=sig;
    const same=previous===g?.id;
    previous=g?.id;
    const top=list.scrollTop, y=detail.scrollTop, x=detail.querySelector(".track")?.scrollLeft;
    const focus=document.activeElement?.dataset.goal;
    list.innerHTML=sorted.map(item=>`<button data-goal="${esc(item.id)}" title="${esc(item.title)}" aria-pressed="${item===g}">
      ${icon(item.category==="포트폴리오"?"pen":item.category==="프로젝트"?"flag":"book")}
      <span>${esc(item.title)}</span><em>${milestones(item).percent}%</em></button>`).join("");
    list.scrollTop=top;
    if(focus) [...list.children].find(el=>el.dataset.goal===focus)?.focus({preventScroll:true});
    if(!g) {
      detail.innerHTML='<div class="mapEmpty">'+(goals.length?"이 상태의 목표가 없습니다.":message?esc(message):"퀘스트보드의 ✧ 목표 관리자에서 목표를 추가하세요.")+'</div>';
      if(!goals.length)notice.hidden=true;
      return;
    }
    const {steps,done,current,percent}=milestones(g);
    const line=steps.map((step,i)=>{
      const status=step.done?"완료":i===current?"현재 단계":g.state==="active"?"예정":"미완료";
      return `<div class="point ${step.done?"passed":i===current?"current":""}" data-step="${esc(step.id)}" ${i===current?'aria-current="step"':""}>
        <div class="dot" aria-label="${status}">${step.done?"✓":""}</div>
        <div>${esc(step.title)}</div>
        ${step.done?`<small>완료 ${esc(fmt(step.done))}</small>`:step.planned?`<small>예정 ${esc(fmt(step.planned))}</small>`:""}
      </div>`;
    }).join("");
    detail.innerHTML=`<div class="mapSummary">
      <div><div class="mapTitle">${icon("book")}<strong>${esc(g.title)}</strong><small>${labels[g.state]||"기타"}</small></div>
      <p>${g.deadline?`<span>마감 ${esc(fmt(g.deadline))}</span>`:""} ${current>=0?`<button class="schedule" data-a="schedule" data-k="${esc(g.id)}">일정 설정</button>`:""}</p></div>
      <div class="meter"><strong>${percent}%</strong><progress aria-label="단계 진행률" max="100" value="${percent}"></progress>${done} / ${steps.length}</div>
      </div>
      ${steps.length?`<div class="track" tabindex="0" aria-label="마일스톤 순서">${line}</div>`:'<div class="mapEmpty">등록된 단계가 없습니다.</div>'}
      <div class="mapCards">${card(steps[current],false)}${card(current<0?null:steps[current+1],true)}</div>`;
    detail.scrollTop=same?y:0;
    const track=detail.querySelector(".track");
    if(track){
      const active=track.querySelector(".current");
      if(same&&x!=null)track.scrollLeft=x;
      else if(active)track.scrollLeft=active.offsetLeft+(active.clientWidth-track.clientWidth)/2;
    }
  }
  list.onclick=e=>{
    const id=e.target.closest("button")?.dataset.goal;
    if(!id)return;
    selected=id;
    try{localStorage.setItem(key,id)}catch{}
    render();
  };
  filter.onchange=()=>{list.scrollTop=0;render()};
  function show(on){
    root.hidden=!on;
    root.parentElement.classList.toggle("returning",!on);
    root.parentElement.classList.toggle("mapping",on);
    render();
    by(on?"toBoard":"toMap").focus({preventScroll:true});
  }
  by("toMap").onclick=()=>show(true);
  by("toBoard").onclick=()=>show(false);
  return {render,back:()=>show(false),visible:()=>!root.hidden};
}
