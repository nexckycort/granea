const email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const emailLooksValid=(value:string)=>value.trim()===''||email.test(value.trim());

/** What to send, or null while the form is incomplete. */
export function feedbackPayload(form:{message:string;email:string}){
 const message=form.message.trim(),address=form.email.trim();
 if(!message||!emailLooksValid(address))return null;
 return address?{message,email:address}:{message};
}
