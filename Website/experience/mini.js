import {createNoteEditor} from '../../Web/src/editor';
const shell=document.querySelector('#editor');
let edit, id, snapshot;

window.showNote=(pageID,doc,save)=>{
 const next=JSON.stringify(doc);
 if(!edit||pageID!==id){
  edit?.destroy();shell.replaceChildren();id=pageID;snapshot=null;
  edit=createNoteEditor(shell,()=>{
   const json=edit.getJSON();
   snapshot=JSON.stringify(json);
   save(id,json);
  });

  shell.scrollTop=0;
 }
 if(next===snapshot||edit.view.composing)return;
 snapshot=next;
 edit.chain().setMeta('addToHistory',false).setContent(doc,{emitUpdate:false}).run();
};
window.resetNote=()=>{edit?.destroy();edit=null;shell.replaceChildren();};
