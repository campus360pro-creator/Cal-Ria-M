import {z} from 'zod'

// Phone and email rules for every record-creation form. The phone rule mirrors `toE164` in
// cal-ria-m-backend/packages/contracts/src/phone.ts: change both together.
export const PHONE_ERROR='Enter a valid mobile number: 10 digits starting with 6–9 (+91 optional), or +country code and number.'
export const EMAIL_ERROR='Enter a valid email address.'

const INDIAN_MOBILE=/^(?:\+91)?[6-9]\d{9}$/
const INTERNATIONAL=/^[+\d\s().-]+$/

export function isValidPhone(raw:string){
 const value=raw.trim(),digits=value.replace(/\D/g,'')
 // A country code other than +91 keeps the wider international format.
 if(value.startsWith('+')&&!digits.startsWith('91'))return INTERNATIONAL.test(value)&&/^[1-9]\d{7,14}$/.test(digits)
 return INDIAN_MOBILE.test(value.replace(/[\s-]/g,''))
}

const emailAddress=z.email().max(254)
export const isValidEmail=(raw:string)=>emailAddress.safeParse(raw.trim()).success

export type ContactErrors={phone?:string;email?:string}
/** Blank values pass: whether a field is required stays the form's own decision. */
export function contactErrors({phone='',email=''}:{phone?:string;email?:string}):ContactErrors{
 const errors:ContactErrors={}
 if(phone.trim()&&!isValidPhone(phone))errors.phone=PHONE_ERROR
 if(email.trim()&&!isValidEmail(email))errors.email=EMAIL_ERROR
 return errors
}
