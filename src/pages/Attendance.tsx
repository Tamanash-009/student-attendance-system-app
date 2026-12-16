import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Download, CheckCircle2, XCircle } from 'lucide-react';
import * as Papa from 'papaparse';

import type { Student, AttendanceRecord } from '../types';
import { studentService } from '../services/studentService';
import { attendanceService } from '../services/attendanceService';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';

export const Attendance = () => {
  const [date, setDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [students, setStudents] = useState<Student[]>([]);
  const [records, setRecords] = useState<Record<string, AttendanceRecord>>({});
  const [filter, setFilter] = useState<'All' | 'Present' | 'Absent'>('All');

  const [phase,setPhase] = useState<'loading'|'ready'|'saving'|'error'>('loading');
  const [reload,retry] = useState(0);
  const [notice,tell] = useState('');
  const [bulk,confirmBulk] = useState<'Present'|'Absent'|null>(null);
  useEffect(() => {
    let active=true;
    setPhase('loading');
    tell('');confirmBulk(null);setStudents([]);setRecords({});
    Promise.all([studentService.getAll(),attendanceService.getByDate(date)])
      .then(([roster,marks])=>{
        if (!active) return;
        setStudents(roster);
        setRecords(Object.fromEntries(marks.map(mark=>[mark.studentId,mark])));
        setPhase('ready');
      }).catch(()=>{if(active)setPhase('error')});
    return ()=>{active=false};
  },[date,reload]);

  async function save(marks: AttendanceRecord[]) {
    if(phase!=='ready'||!marks.length)return;
    setPhase('saving');tell('Saving…');confirmBulk(null);
    try {
      await attendanceService.markMultiple(marks);
      setRecords(prev=>({...prev,...Object.fromEntries(marks.map(mark=>[mark.studentId,mark]))}));
      tell('Saved');
    } catch {
      tell('Save failed. Your previous marks are still displayed. Retry or reload.');
    } finally {setPhase('ready')}
  }
  const markAttendance=(studentId:string,status:'Present'|'Absent')=>save([{studentId,date,status}]);
  const present=students.filter(s=>records[s.id]?.status==='Present').length;
  const absent=students.filter(s=>records[s.id]?.status==='Absent').length;
  const marked=present+absent;
  const disabled=phase!=='ready'||!students.length;

  const handleExportCSV = () => {
    const dataToExport = students.map(s => ({
      Name: s.name,
      RollNumber: s.rollNumber,
      Class: s.classSection,
      Date: date,
      Status: records[s.id]?.status || 'Not Marked'
    }));

    const csv = Papa.unparse(dataToExport,{escapeFormulae:true});
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.setAttribute('download', `attendance_${date}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredStudents = students.filter(s => {
    if (filter === 'All') return true;
    const status = records[s.id]?.status;
    if (filter === 'Present') return status === 'Present';
    if (filter === 'Absent') return status === 'Absent';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Attendance</h1>
          <p className="text-muted-foreground mt-1">Mark daily attendance for students.</p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Input 
            type="date" aria-label="Attendance date" required disabled={phase==="saving"} 
            value={date} 
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="w-auto"
          />
          <Button variant="outline" disabled={disabled} onClick={handleExportCSV}>
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      <section className="rounded-3xl bg-gradient-to-br from-slate-950 to-indigo-950 p-6 text-white">
        <div className="flex flex-wrap items-baseline justify-between gap-3"><h2 className="text-lg font-semibold">Daily register</h2><span className="text-sm text-indigo-100" role="status">{phase==='loading'?'Loading roster…':notice}</span></div>
        {phase==='error'?<p role="alert">Register unavailable. <button className="underline" onClick={()=>retry(n=>n+1)}>Retry</button></p>:phase!=='loading'&&<>
        <div className="mt-5 text-4xl font-bold tabular-nums">{marked}<span className="text-xl font-normal text-indigo-200"> / {students.length} marked</span></div>
        <div className="my-4 flex h-2 overflow-hidden rounded-full bg-white/20" aria-hidden><div className="bg-emerald-300" style={{width:100*present/(students.length||1)+'%'}}/><div className="bg-rose-300" style={{width:100*absent/(students.length||1)+'%'}}/></div>
        <div className="flex flex-wrap gap-4 text-sm"><span className="text-emerald-200">{present} present</span><span className="text-rose-200">{absent} absent</span><span>{students.length-marked} left</span></div>
        {notice.startsWith('Save failed')&&<button onClick={()=>retry(n=>n+1)} className="mt-3 underline">Reload register</button>}</>}
      </section>
      {bulk&&<div role="alert" className="rounded-xl border p-4">Mark all {students.length} students {bulk.toLowerCase()} for {date}? This includes hidden rows and replaces earlier marks.
        <div className="mt-3 flex gap-3"><Button variant="outline" onClick={()=>confirmBulk(null)}>Cancel</Button>
        <Button disabled={disabled} onClick={()=>save(students.map(s=>({studentId:s.id,date,status:bulk})))}>Confirm all</Button></div></div>}
      {phase!=='error'&&phase!=='loading'&&<Card className="p-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
          <div className="flex bg-muted p-1 rounded-md">
            {['All', 'Present', 'Absent'].map(f => (
              <button
                key={f}
                className={`px-4 py-1.5 text-sm font-medium rounded-sm transition-all ${
                  filter === f ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
                onClick={() => setFilter(f as any)}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={disabled} onClick={() => confirmBulk('Present')} className="text-emerald-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950">
              <CheckCircle2 className="w-4 h-4 mr-2" /> Mark All Present
            </Button>
            <Button variant="outline" size="sm" disabled={disabled} onClick={() => confirmBulk('Absent')} className="text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950">
              <XCircle className="w-4 h-4 mr-2" /> Mark All Absent
            </Button>
          </div>
        </div>

        <div className="rounded-md border border-border overflow-x-auto">
          <table className="w-full text-sm text-left max-sm:[&_thead]:hidden max-sm:[&_tr]:flex max-sm:[&_tr]:flex-wrap max-sm:[&_tr]:items-center max-sm:[&_td]:p-2 max-sm:[&_td:last-child]:ml-auto">
            <thead className="bg-secondary text-secondary-foreground font-medium border-b border-border">
              <tr>
                <th className="px-4 py-3">Student Name</th>
                <th className="px-4 py-3">Roll Number</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    No students found for this filter.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => {
                  const status = records[student.id]?.status;
                  return (
                    <tr key={student.id} className="border-b border-border/50 hover:bg-muted/50 transition-colors">
                      <td className="px-4 py-3 font-medium">{student.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{student.rollNumber}</td>
                      <td className="px-4 py-3 text-center">
                        {status === 'Present' && (
                          <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-500">
                            Present
                          </span>
                        )}
                        {status === 'Absent' && (
                          <span className="inline-flex items-center rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-semibold text-rose-500">
                            Absent
                          </span>
                        )}
                        {!status && (
                          <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                            Not Marked
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right flex justify-end gap-2">
                        <Button 
                          size="sm" 
                          variant={status === 'Present' ? 'default' : 'outline'}
                          className={status === 'Present' ? 'bg-emerald-500 hover:bg-emerald-600' : ''}
                          disabled={disabled || !!bulk} onClick={() => markAttendance(student.id, 'Present')}
                        >
                          Present
                        </Button>
                        <Button 
                          size="sm" 
                          variant={status === 'Absent' ? 'destructive' : 'outline'}
                          disabled={disabled || !!bulk} onClick={() => markAttendance(student.id, 'Absent')}
                        >
                          Absent
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>}
    </div>
  );
};
