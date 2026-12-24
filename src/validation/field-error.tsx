/** Inline message under a field. Keep it outside the <label> so it does not become part of the field's name. */
export function FieldError({id,message}:{id:string;message?:string}){
 return message?<p id={id} role="alert" className="form-error">{message}</p>:null
}

/** Ties an input to its `FieldError`. */
export const invalidProps=(id:string,message?:string)=>message?{'aria-invalid':true,'aria-describedby':id} as const:{}
