import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, RotateCcw, X } from 'lucide-react';
import { scoreBoardPoint } from './boardScoring.js';
import './camera-reader.css';

function scoreAt(point, calibration) {
  const { center, edge, top } = calibration;
  const dx = point.x - center.x, dy = point.y - center.y;
  const topAngle = Math.atan2(top.x - center.x, -(top.y - center.y));
  const dartAngle = Math.atan2(dx, -dy);
  const angle = ((dartAngle - topAngle) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  const edgeRadius = Math.hypot(edge.x - center.x, edge.y - center.y);
  const radius = Math.hypot(dx, dy) / edgeRadius * 505;
  return scoreBoardPoint(Math.sin(angle) * radius * 0.708 / 700, Math.cos(angle) * radius * 0.708 / 700);
}

function imageFromUrl(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

// Looks for a stable, elongated changed region in the fixed camera frame.
async function findChangedDartTip(beforeUrl, afterUrl, calibration) {
  const [before, after] = await Promise.all([imageFromUrl(beforeUrl), imageFromUrl(afterUrl)]);
  const width = 480, height = Math.round(width * after.naturalHeight / after.naturalWidth);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(before, 0, 0, width, height);
  const a = context.getImageData(0, 0, width, height).data;
  context.drawImage(after, 0, 0, width, height);
  const b = context.getImageData(0, 0, width, height).data;
  const mask = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    if (Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]) > 105) mask[i] = 1;
  }
  const visited = new Uint8Array(mask.length), candidates = [];
  const centerX = calibration.center.x * width, centerY = calibration.center.y * height;
  const boardRadius = Math.hypot((calibration.edge.x - calibration.center.x) * width, (calibration.edge.y - calibration.center.y) * height);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || visited[start]) continue;
    const stack = [start], xs = [], ys = [];
    visited[start] = 1;
    while (stack.length) {
      const index = stack.pop(), x = index % width, y = (index / width) | 0;
      xs.push(x); ys.push(y);
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const nx = x + ox, ny = y + oy, next = ny * width + nx;
        if ((ox || oy) && nx >= 0 && nx < width && ny >= 0 && ny < height && mask[next] && !visited[next]) {
          visited[next] = 1; stack.push(next);
        }
      }
    }
    if (xs.length < 24 || xs.length > width * height * 0.08) continue;
    const meanX = xs.reduce((sum, value) => sum + value, 0) / xs.length;
    const meanY = ys.reduce((sum, value) => sum + value, 0) / ys.length;
    let xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < xs.length; i++) {
      const dx = xs[i] - meanX, dy = ys[i] - meanY;
      xx += dx * dx; yy += dy * dy; xy += dx * dy;
    }
    const direction = 0.5 * Math.atan2(2 * xy, xx - yy), ux = Math.cos(direction), uy = Math.sin(direction);
    let min = Infinity, max = -Infinity, minX = 0, minY = 0, maxX = 0, maxY = 0;
    for (let i = 0; i < xs.length; i++) {
      const projection = (xs[i] - meanX) * ux + (ys[i] - meanY) * uy;
      if (projection < min) { min = projection; minX = xs[i]; minY = ys[i]; }
      if (projection > max) { max = projection; maxX = xs[i]; maxY = ys[i]; }
    }
    const length = max - min;
    if (length < 16 || length / Math.max(1, Math.sqrt(xs.length)) < 1.35) continue;
    const tip = Math.hypot(minX - centerX, minY - centerY) < Math.hypot(maxX - centerX, maxY - centerY) ? { x: minX, y: minY } : { x: maxX, y: maxY };
    if (Math.hypot(tip.x - centerX, tip.y - centerY) > boardRadius * 1.12) continue;
    candidates.push({ x: tip.x / width, y: tip.y / height, length });
  }
  candidates.sort((left, right) => right.length - left.length);
  return candidates[0] || null;
}

export default function CameraReader({ onHit, remainingDarts, onClose }) {
  const videoRef = useRef(null);
  const imageRef = useRef(null);
  const viewRef = useRef(null);
  const streamRef = useRef(null);
  const referenceRef = useRef('');
  const [error, setError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [photo, setPhoto] = useState('');
  const [points, setPoints] = useState([]);
  const [calibration, setCalibration] = useState(null);
  const [detectedPoint, setDetectedPoint] = useState(null);
  const [result, setResult] = useState(null);
  const [stage, setStage] = useState('camera');

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('La fotocamera richiede un browser compatibile e una connessione sicura HTTPS.');
      return;
    }
    setError('');
    try {
      if (!streamRef.current) streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (videoRef.current) videoRef.current.srcObject = streamRef.current;
    } catch { setCameraReady(false); setError('Fotocamera non disponibile. Consenti l’accesso e riprova.'); }
  }, []);

  useEffect(() => {
    if (stage === 'camera' || stage === 'waiting') startCamera();
  }, [stage, startCamera]);
  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), []);

  function snapshot() {
    const video = videoRef.current;
    if (!video?.videoWidth) return '';
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(640, video.videoWidth);
    canvas.height = Math.round(canvas.width * video.videoHeight / video.videoWidth);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  function captureCalibration() {
    const captured = snapshot();
    if (!captured) return;
    setPhoto(captured); setPoints([]); setStage('center');
  }

  useEffect(() => {
    if (stage !== 'waiting' || !calibration || !referenceRef.current) return undefined;
    let active = true, stablePoint = null, stableFrames = 0, timer;
    async function scan() {
      if (!active) return;
      const captured = snapshot();
      if (!captured) { timer = setTimeout(scan, 500); return; }
      try {
        const found = await findChangedDartTip(referenceRef.current, captured, calibration);
        if (!active) return;
        if (found && stablePoint && Math.hypot((found.x - stablePoint.x) * 480, (found.y - stablePoint.y) * 480) < 14) stableFrames++;
        else { stablePoint = found; stableFrames = found ? 1 : 0; }
        if (found && stableFrames >= 3) {
          setPhoto(captured); setDetectedPoint(found); setResult(scoreAt(found, calibration)); setStage('review');
          return;
        }
      } catch { /* Skip a transient or unreadable frame. */ }
      timer = setTimeout(scan, 650);
    }
    timer = setTimeout(scan, 650);
    return () => { active = false; clearTimeout(timer); };
  }, [calibration, stage]);

  function markerStyle(point) {
    const image = imageRef.current, view = viewRef.current;
    if (!image?.naturalWidth || !view) return {};
    const scale = Math.min(view.clientWidth / image.naturalWidth, view.clientHeight / image.naturalHeight);
    const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    return { left: `${((view.clientWidth - width) / 2 + point.x * width) / view.clientWidth * 100}%`, top: `${((view.clientHeight - height) / 2 + point.y * height) / view.clientHeight * 100}%` };
  }

  function pointFromClick(event) {
    const rect = event.currentTarget.getBoundingClientRect(), image = imageRef.current;
    const scale = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
    const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    const x = (event.clientX - rect.left - (rect.width - width) / 2) / width;
    const y = (event.clientY - rect.top - (rect.height - height) / 2) / height;
    return x < 0 || x > 1 || y < 0 || y > 1 ? null : { x, y };
  }

  function handlePhotoClick(event) {
    const point = pointFromClick(event);
    if (!point) return;
    if (stage === 'center') { setPoints([point]); setStage('radius'); }
    else if (stage === 'radius') { setPoints(current => [...current, point]); setStage('twenty'); }
    else if (stage === 'twenty') {
      const next = [...points, point];
      setPoints(next); setCalibration({ center: next[0], edge: next[1], top: next[2] }); setStage('emptyReady');
    } else if (stage === 'manual') {
      setDetectedPoint(point); setResult(scoreAt(point, calibration)); setStage('review');
    }
  }

  function useEmptyReference() {
    referenceRef.current = photo;
    setPhoto(''); setPoints([]); setStage('waiting');
  }

  function requestManualFrame() {
    const captured = snapshot();
    if (!captured) return;
    setPhoto(captured); setDetectedPoint(null); setResult(null); setStage('manual');
  }

  function confirmResult() {
    if (!result || !photo) return;
    onHit(result);
    referenceRef.current = photo;
    if (remainingDarts <= 1) { onClose(); return; }
    setPhoto(''); setPoints([]); setResult(null); setDetectedPoint(null); setStage('waiting');
  }

  const instruction = stage === 'center' ? 'Tocca il centro del bull' : stage === 'radius' ? 'Tocca il bordo esterno del doppio' : stage === 'twenty' ? 'Tocca il centro del settore 20' : 'Tocca la punta della freccetta';
  const imageMarkers = stage === 'review' && detectedPoint ? [detectedPoint] : points;
  return <div className="camera-reader-backdrop" role="dialog" aria-modal="true" aria-label="Lettura freccette con fotocamera">
    <section className="camera-reader">
      <header><div><span>LETTURA CON FOTOCAMERA</span><h2>{stage === 'camera' ? 'Inquadra la tavola vuota' : stage === 'waiting' ? 'Rilevamento automatico attivo' : stage === 'emptyReady' ? 'Calibrazione completata' : stage === 'review' ? result?.label : instruction}</h2></div><button type="button" className="camera-reader-close" onClick={onClose} aria-label="Chiudi"><X size={20}/></button></header>
      <div className="camera-reader-view" ref={viewRef}>
        {photo ? <button type="button" className="camera-photo-target" onClick={handlePhotoClick} disabled={!['center','radius','twenty','manual'].includes(stage)} aria-label={instruction}><img ref={imageRef} src={photo} alt="Foto del bersaglio"/>{imageMarkers.map((point,index)=><i key={index} style={markerStyle(point)}>{stage === 'review' ? '✓' : index + 1}</i>)}</button> : <><video ref={videoRef} autoPlay muted playsInline onLoadedData={()=>setCameraReady(true)}/><div className={'camera-live-status '+(cameraReady?'is-ready':'')}>{cameraReady?<><i/> Camera accesa · rilevo nuovi lanci</>:'Avvio fotocamera…'}</div></>}
      </div>
      {error&&<p className="camera-reader-error" role="alert">{error}</p>}
      <p className="camera-reader-hint">{stage === 'camera' ? 'Fissa il telefono e fotografa una volta la tavola vuota. Dopo la calibrazione la camera resta accesa e controlla i lanci in continuo.' : stage === 'emptyReady' ? 'Calibrazione completata. Avvia il monitoraggio automatico prima di lanciare.' : stage === 'waiting' ? 'Lascia la tavola ferma dopo il lancio: la camera cerca continuamente una nuova freccetta.' : stage === 'review' ? `Punteggio proposto: ${result?.label} (${result?.score}). Confermalo oppure correggi la punta sulla foto.` : stage === 'manual' ? 'Tocca manualmente la punta della freccetta sulla foto.' : instruction}</p>
      <footer>
        {stage === 'camera' && <button type="button" className="camera-reader-capture" onClick={captureCalibration} disabled={!!error||!cameraReady}><Camera size={17}/> Calibra tavola</button>}
        {stage === 'emptyReady' && <><button type="button" className="camera-reader-secondary" onClick={()=>{setPhoto('');setPoints([]);setStage('camera')}}><RotateCcw size={15}/> Rifai calibrazione</button><button type="button" className="camera-reader-capture" onClick={useEmptyReference}><Check size={16}/> Avvia rilevamento</button></>}
        {stage === 'waiting' && <button type="button" className="camera-reader-secondary" onClick={requestManualFrame} disabled={!!error||!cameraReady}><Camera size={16}/> Inserisci manualmente</button>}
        {stage === 'review' && <><button type="button" className="camera-reader-secondary" onClick={()=>setStage('manual')}>Correggi punta</button><button type="button" className="camera-reader-capture" onClick={confirmResult}><Check size={16}/> Conferma {result?.score}</button></>}
        {stage === 'manual' && <button type="button" className="camera-reader-secondary" onClick={()=>{setPhoto('');setDetectedPoint(null);setResult(null);setStage('waiting')}}><RotateCcw size={15}/> Torna al rilevamento</button>}
        {['center','radius','twenty'].includes(stage) && <button type="button" className="camera-reader-secondary" onClick={()=>{setPhoto('');setPoints([]);setStage('camera')}}><RotateCcw size={15}/> Rifai foto</button>}
      </footer>
      <small>Analisi locale sul dispositivo. Fotocamera fissa e luce stabile aiutano il confronto; verifica il punteggio proposto.</small>
    </section>
  </div>;
}
