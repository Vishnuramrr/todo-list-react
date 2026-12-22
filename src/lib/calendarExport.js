import { calendarShift,validateCalendarEvent } from './calendar.js'
import { requireDate,validateId } from './habits.js'
import { clock,validatePlan } from './planner.js'

// RFC 5545: escape TEXT and fold at 75 UTF-8 octets, never inside a code point.
const text=value=>String(value).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'')
function fold(line){let result='',part='',bytes=0;for(const char of line){const size=new TextEncoder().encode(char).length;if(bytes+size>75){result+=part+'\r\n';part=' ';bytes=1}part+=char;bytes+=size}return result+part}
const date=value=>{requireDate(value);return value.replaceAll('-','')}
const time=(day,value)=>date(day)+'T'+value.replace(':','')+'00'
const uid=value=>encodeURIComponent(String(value))+'@myspace.local'
function serialize(rows,now){
  if(!rows.length)throw new Error('There are no calendar items to export.')
  const stamp=new Date(now).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MySpace//Local Export//EN','CALSCALE:GREGORIAN']
  for(const row of rows)lines.push('BEGIN:VEVENT','UID:'+uid(row.uid),'DTSTAMP:'+stamp,...row.dates,'SUMMARY:'+text(row.title),'CLASS:PRIVATE','TRANSP:'+row.transparency,'END:VEVENT')
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n')+'\r\n'
}
export function exportPlanCalendar(input,now=new Date()){
  const plan=validatePlan(input)
  validateId(plan.id,'Plan')
  return serialize(plan.blocks.map(block=>({uid:`plan-${plan.id}-${block.key}`,title:block.title,dates:['DTSTART:'+time(plan.date,clock(block.start)),'DTEND:'+time(plan.date,clock(block.end))],transparency:'TRANSPARENT'})),now)
}
export function exportEventCalendar(events,from,to,now=new Date()){
  requireDate(from);requireDate(to);if(to<from)throw new Error('Choose a valid export date range.')
  const rows=events.filter(event=>!event.archived&&event.startDate<=to&&event.endDate>=from).map(event=>{
    validateId(event.id,'Event')
    // This export contains no alarms; unrelated reminder metadata cannot block it.
    const valid=validateCalendarEvent({...event,reminder:undefined})
    const dates=valid.allDay?['DTSTART;VALUE=DATE:'+date(valid.startDate),'DTEND;VALUE=DATE:'+date(calendarShift(valid.endDate,1))]:['DTSTART:'+time(valid.startDate,valid.startTime),'DTEND:'+time(valid.endDate,valid.endTime)]
    return {uid:`event-${event.id}`,title:valid.title,dates,transparency:'OPAQUE'}
  })
  return serialize(rows,now)
}
export function downloadCalendar(contents,filename){
  const url=URL.createObjectURL(new Blob([contents],{type:'text/calendar;charset=utf-8'}))
  try{const link=document.createElement('a');link.href=url;link.download=filename;link.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
