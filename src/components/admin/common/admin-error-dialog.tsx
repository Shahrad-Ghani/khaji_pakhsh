"use client";

import {useEffect,useId,useRef} from "react";
import shell from "@/app/admin/admin.module.css";
import css from "./admin-error-dialog.module.css";

export type AdminErrorNotice = {
  title: string;
  message: string;
  details?: readonly string[];
};

/**
 * Reusable, acknowledgement-only alert dialog.
 * Pass only safe, localized user-facing messages (not exception or raw API text).
 * Native modal top layer makes the rest of the interface inert.
 */
export function AdminErrorDialog({notice,onDismiss}:{
  notice:AdminErrorNotice;
  onDismiss:()=>void;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  const titleId=useId(), descriptionId=useId();
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    if(!dialog.open)dialog.showModal();
    return ()=>{if(dialog.open)dialog.close();};
  },[]);
  function dismiss(){
    const dialog=ref.current;
    if(dialog?.open)dialog.close();
    onDismiss();
  }
  return <dialog ref={ref} dir="rtl" role="alertdialog" aria-modal="true"
    aria-labelledby={titleId} aria-describedby={descriptionId}
    className={css.dialog} onCancel={event=>{event.preventDefault();dismiss();}}>
    <div className={css.body}>
      <span className={css.symbol} aria-hidden="true">!</span>
      <h2 id={titleId}>{notice.title}</h2>
      <div id={descriptionId} className={css.description}>
        <p>{notice.message}</p>
        {!!notice.details?.length&&<ul className={css.details}>{notice.details.map((detail,index)=><li key={index}>{detail}</li>)}</ul>}
      </div>
      <button type="button" className={`${shell.primaryButton} ${css.acknowledge}`} autoFocus onClick={dismiss}>متوجه شدم</button>
    </div>
  </dialog>;
}
