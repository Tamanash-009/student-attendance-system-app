import type { AttendanceRecord, AttendanceStats } from '../types';
import { supabase } from '../lib/supabase';
import { studentService } from './studentService';

const TABLE_NAME = 'attendance_records';

export const attendanceService = {
  getAll: async (): Promise<AttendanceRecord[]> => {
    const { data, error } = await supabase.from(TABLE_NAME).select('*');
    if (error) {
      console.error('Error fetching attendance:', error);
      throw error;
    }
    return data as AttendanceRecord[];
  },

  getByDate: async (date: string): Promise<AttendanceRecord[]> => {
    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('*')
      .eq('date', date);
    if (error) {
      console.error('Error fetching attendance by date:', error);
      throw error;
    }
    return data as AttendanceRecord[];
  },

  markAttendance: async (studentId: string, date: string, status: 'Present' | 'Absent'): Promise<AttendanceRecord> => {
    const record: AttendanceRecord = { studentId, date, status };
    
    await attendanceService.markMultiple([record]);
    return record;
  },

  markMultiple: async (records: AttendanceRecord[]): Promise<void> => {
    if (!records.length) return;
    const {error} = await supabase.from(TABLE_NAME)
      .upsert(records, {onConflict: 'studentId,date'});
    if (error) throw error;
  },

  getStats: async (): Promise<AttendanceStats> => {
    const [students, allRecords] = await Promise.all([
      studentService.getAll(),
      attendanceService.getAll()
    ]);
    
    const totalStudents = students.length;
    let presentCount = 0;
    let absentCount = 0;

    allRecords.forEach(record => {
      if (record.status === 'Present') presentCount++;
      if (record.status === 'Absent') absentCount++;
    });

    const totalMarked = presentCount + absentCount;
    const attendancePercentage = totalMarked === 0 ? 0 : Math.round((presentCount / totalMarked) * 100);

    return {
      totalStudents,
      presentCount,
      absentCount,
      attendancePercentage
    };
  }
};
