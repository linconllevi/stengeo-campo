// Áudio das descrições. Grava sem internet e guarda no celular a cada poucos segundos: se o app fechar no meio, o que foi dito não se perde.
import * as db from './storage.js';
const LIMITE_S = 300, LIMITE_BYTES = 4e6; // 5 minutos por gravação; dá para gravar quantas quiser no mesmo campo
const FORMATOS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
let g = null;
export const podeGravar = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
/** A gravação em andamento, ou null. */
export const gravando = () => g;
export const tempo = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** dados: { id, visita, alvo }. aoTempo(segundos) a cada segundo. aoFim(registro) recebe o áudio inteiro, uma vez só. */
export async function comecar(dados, aoTempo, aoFim) {
  if (g) throw new Error('Já há uma gravação em andamento. Pare antes de começar outra.');
  g = { ...dados, preparando: true };
  let som;
  try { som = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { g = null; throw new Error(e.name === 'NotAllowedError' ? 'Libere o microfone para este site nas permissões do navegador.' : 'O microfone não está disponível. Veja se outro app está usando.'); }
  try {
    const tipo = FORMATOS.find(f => MediaRecorder.isTypeSupported(f)), rec = new MediaRecorder(som, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32000 });
    const eu = g = { ...dados, at: new Date().toISOString(), s: 0 }, partes = [], ini = performance.now(), mime = (rec.mimeType || tipo || 'audio/webm').split(';')[0];
    let bytes = 0, tela = null;
    const registro = () => ({ ...dados, at: eu.at, s: Math.round((performance.now() - ini) / 1000), mime, blob: new Blob(partes, { type: mime }) });
    navigator.wakeLock?.request('screen').then(t => { tela = t; if (g !== eu) t.release(); }).catch(() => {}); // a tela não apaga enquanto grava
    const relogio = setInterval(() => { eu.s = (performance.now() - ini) / 1000; aoTempo(eu.s); if (eu.s >= LIMITE_S) parar(); }, 500);
    eu.fim = new Promise((ok, no) => {
      rec.ondataavailable = e => { if (!e.data.size) return; partes.push(e.data); bytes += e.data.size; db.set('gravando', registro()).catch(() => {}); if (bytes > LIMITE_BYTES) parar(); };
      rec.onstop = async () => {
        clearInterval(relogio); som.getTracks().forEach(t => t.stop()); tela?.release().catch(() => {}); if (g === eu) g = null;
        try { await aoFim(registro()); ok(); } catch (e) { no(e); }
      };
    });
    eu.fim.catch(() => {});
    eu.parar = () => { if (rec.state !== 'inactive') rec.stop(); };
    som.getAudioTracks()[0].onended = eu.parar; // ligação ou outro app tomou o microfone: guarda o que já foi dito
    rec.start(3000); aoTempo(0);
  } catch (e) { som.getTracks().forEach(t => t.stop()); g = null; throw new Error('Este celular não conseguiu gravar áudio. Escreva o texto.'); }
}
/** Para e espera o áudio ficar guardado. */
export async function parar() { const x = g; if (!x?.parar) return; x.parar(); await x.fim; }
/** O que ficou de uma gravação interrompida (app fechado, bateria). */
export const interrompida = () => db.get('gravando');
export const guardada = () => db.set('gravando', null);
export const emTexto = r => new Promise((ok, no) => { const l = new FileReader(); l.onload = () => ok(`data:${r.mime};base64,${l.result.split(',')[1] || ''}`); l.onerror = () => no(new Error('Não foi possível ler o áudio.')); l.readAsDataURL(r.blob); });
