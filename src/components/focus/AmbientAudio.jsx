import { useLanguage } from '../ui/LanguageProvider'
import { useEffect, useRef, useState } from 'react'

export default function AmbientAudio({running}){
  const {t}=useLanguage()

  const audio=useRef(null),[playing,setPlaying]=useState(false),[volume,setVolume]=useState(10),[error,setError]=useState('')
  function stop(){const current=audio.current;audio.current=null;if(current){current.source.stop();void current.context.close().catch(()=>{})}}
  useEffect(()=>()=>stop(),[])
  useEffect(()=>{if(!running){stop();setPlaying(false)}},[running])
  return <div className="ms-focus-audio"><button className="ms-button" disabled={!running} aria-pressed={playing} onClick={async()=>{
    setError('');if(playing){stop();setPlaying(false);return}
    try{
      const Context=window.AudioContext || window.webkitAudioContext;if(!Context)throw new Error('Ambient audio is unavailable in this browser.')
      const context=new Context(),buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate),data=buffer.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
      const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain()
      source.buffer=buffer;source.loop=true;filter.type='lowpass';filter.frequency.value=550;gain.gain.value=volume/500
      source.connect(filter);filter.connect(gain);gain.connect(context.destination);source.start();audio.current={context,source,gain}
      await context.resume();if(audio.current?.context===context)setPlaying(true)
    }catch(failure){stop();setPlaying(false);setError(failure.message)}
  }}>{playing?t("Stop ambient sound"):t("Play soft noise")}</button><label>{t("Volume")}<input type="range" min="0" max="30" value={volume} onChange={event=>{const value=Number(event.target.value);setVolume(value);if(audio.current)audio.current.gain.gain.value=value/500}} /></label>{error && <p role="alert">{t(error)}</p>}</div>
}
