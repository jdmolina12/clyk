import {solveChallenge} from './vendor/index.js';
export async function proof(action){
 try{
  const r=await fetch('/api/challenge?action='+encodeURIComponent(action),{cache:'no-store'});
  if(!r.ok)throw Error();
  const {challenge,salt,algorithm,maxnumber,signature}=await r.json();
  const result=await solveChallenge(challenge,salt,algorithm,maxnumber).promise;
  return {challenge,salt,algorithm,signature,number:result.number};
 }catch{throw Error('No pudimos verificar el formulario. Intenta de nuevo en unos minutos.');}
}
