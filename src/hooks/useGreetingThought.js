import { useEffect,useMemo } from 'react'

const thoughts=[
  'Small steps still move you forward.',
  'Make room for one thing that matters today.',
  'A little progress deserves a little celebration.',
  'Your pace can be steady without being rushed.',
  'Leave a little space in your day to breathe.',
  'Begin with the next useful step.',
  'A thoughtful pause can help you choose your next step.',
  'Build a day that has room for you, too.',
  'You can adjust the plan as your day unfolds.',
  'Let one small promise to yourself guide today.',
  'Give your attention to what you can do now.',
  'Rest belongs in a thoughtful plan.',
  'Today is another chance to begin gently.',
  'Make a little space for something you enjoy.',
  'Your effort matters, even on a quieter day.',
  'Choose a manageable step and give it your attention.',
]

export function useGreetingThought(userId){
  const key=userId?`myspace-greeting-thought:${userId}`:null
  const choice=useMemo(()=>{
    if(!userId)return null
    let previous=-1
    try{const saved=sessionStorage.getItem(`myspace-greeting-thought:${userId}`)??sessionStorage.getItem(`myspace-room-to-grow:${userId}`);if(saved!==null&&/^\d+$/.test(saved))previous=Number(saved)}catch{/* The greeting also works without session storage. */}
    const choices=thoughts.map((_,index)=>index).filter(index=>index!==previous)
    return choices[Math.floor(Math.random()*choices.length)]
  },[userId])
  useEffect(()=>{if(key&&choice!==null)try{sessionStorage.setItem(key,String(choice))}catch{/* No task or preference data is involved. */}},[key,choice])
  return choice===null?'':thoughts[choice]
}
