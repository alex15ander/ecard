(function(){
"use strict";
var root=document.documentElement, kind=root.dataset.ecardUx;
if(!kind)return;
var q=function(s){return document.querySelector(s);};
var toast=document.createElement("div");toast.className="ux-toast";toast.setAttribute("role","status");toast.setAttribute("aria-live","polite");document.body.appendChild(toast);
var timeout;function notify(msg){clearTimeout(timeout);toast.textContent=msg;timeout=setTimeout(function(){toast.textContent="";},3500);}
var contextual=q(".nav-back-pill");if(contextual){var old=contextual.textContent;contextual.textContent="‹ 回電子名片";contextual.setAttribute("aria-label","回電子名片（"+old.replace(/^‹\s*/,"")+"）");}
var theme=q("#themeToggle");
if(theme){
 var label=document.createElement("span");label.className="ux-theme-label";label.setAttribute("aria-hidden","true");theme.appendChild(label);theme.classList.add("ux-theme-ready");
 var paint=function(){label.textContent=root.dataset.theme==="dark"?"淺色模式":"深色模式";};paint();new MutationObserver(paint).observe(root,{attributes:true,attributeFilter:["data-theme"]});
}
if(kind==="map"||kind==="graph"){
 var key="ecard-theme", value=null;
 try{value=localStorage.getItem(key);}catch(e){}
 if(value!=="light"&&value!=="dark") value=matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light";
 theme=q("#uxTheme");function paintMode(){root.dataset.theme=value;theme.textContent=value==="dark"?"☀ 淺色模式":"☾ 深色模式";theme.setAttribute("aria-label",value==="dark"?"切換淺色模式":"切換深色模式");theme.setAttribute("aria-pressed",String(value==="dark"));}
 theme.hidden=false;paintMode();theme.addEventListener("click",function(){value=value==="dark"?"light":"dark";paintMode();try{localStorage.setItem(key,value);}catch(e){}});
}
var clear=q("#clearChecklistBtn");
if(clear){
 var box=clear.closest(".checklist-actions")||clear.parentElement;
 var items=Array.from(document.querySelectorAll(".checklist-input"));var previous=null;
 var progress=document.createElement("p");progress.className="ux-progress";progress.setAttribute("role","status");box.before(progress);
 var undo=document.createElement("button");undo.type="button";undo.className="ux-btn ux-undo";undo.textContent="復原上次清除";undo.hidden=true;box.appendChild(undo);
 function update(){progress.textContent="已核對 "+items.filter(function(i){return i.checked;}).length+"／"+items.length+" 項（僅本頁，未儲存）";}
 clear.addEventListener("click",function(){previous=items.map(function(i){return i.checked;});},true);
 clear.addEventListener("click",function(){undo.hidden=!previous.some(Boolean);update();if(!undo.hidden)notify("勾選已清除，可復原。");});
 undo.addEventListener("click",function(){if(!previous)return;items.forEach(function(i,n){i.checked=previous[n];});previous=null;undo.hidden=true;update();clear.focus();notify("已復原上次勾選。");});
 items.forEach(function(i){i.addEventListener("change",function(){previous=null;undo.hidden=true;update();});});
 window.addEventListener("pageshow",function(){previous=null;undo.hidden=true;update();});update();
}
var back=q(".ux-return");
if(back){back.addEventListener("click",function(){var dest=q("#uxTop");if(dest)dest.focus({preventScroll:true});});}
})();