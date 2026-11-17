const defaultNickname='Iruka 사용자';
/** Saved nickname first; an unsaved (default) profile shows the Google login name when there is one. */
export function getDisplayName(nickname:string|undefined,googleName:string|null|undefined):string {
 const saved=nickname?.trim();
 if(saved&&saved!==defaultNickname)return saved;
 return googleName?.trim()||saved||defaultNickname;
}
