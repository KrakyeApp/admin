'use client';

import { useEffect, useState } from 'react';
import {
  getAcademicYears,
  getClasses,
  getClassRoster,
  type ClassSection,
  type ClassRosterItem,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

export function useClassRosterOptions(academicYearId?: string) {
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [classSectionId, setClassSectionIdState] = useState('');
  const [students, setStudents] = useState<ClassRosterItem['student'][]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadedYearKey, setLoadedYearKey] = useState('');
  const [loadedRosterClassId, setLoadedRosterClassId] = useState('');
  const yearKey = academicYearId ?? 'current';
  const loadingClasses = loadedYearKey !== yearKey;
  const loadingStudents = Boolean(classSectionId) && loadedRosterClassId !== classSectionId;

  useEffect(() => {
    let active = true;

    async function loadClasses() {
      try {
        await Promise.resolve();
        const token = getAccessToken();
        if (!token) throw new Error('Sign in again to load classes.');
        const { academicYears } = await getAcademicYears(token);
        const year = academicYearId
          ? academicYears.find(item => item._id === academicYearId)
          : academicYears.find(item => item.isCurrent)
            ?? [...academicYears].sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
        if (!year) {
          if (active) {
            setClasses([]);
            setClassSectionIdState('');
            setStudents([]);
            setLoadedRosterClassId('');
            setLoadedYearKey(yearKey);
            setError(null);
          }
          return;
        }

        const response = await getClasses(token, { academicYearId: year._id });
        if (active) {
          setClasses(response.classes);
          setClassSectionIdState('');
          setStudents([]);
          setLoadedRosterClassId('');
          setLoadedYearKey(yearKey);
          setError(null);
        }
      } catch (loadError) {
        if (active) {
          setClasses([]);
          setClassSectionIdState('');
          setStudents([]);
          setLoadedRosterClassId('');
          setError(loadError instanceof Error ? loadError.message : 'Could not load classes.');
          setLoadedYearKey(yearKey);
        }
      }
    }

    void loadClasses();
    return () => {
      active = false;
    };
  }, [academicYearId, yearKey]);

  useEffect(() => {
    if (!classSectionId) return;
    let active = true;

    async function loadRoster() {
      try {
        await Promise.resolve();
        const token = getAccessToken();
        if (!token) throw new Error('Sign in again to load this class roster.');
        const response = await getClassRoster(token, classSectionId);
        if (active) {
          setStudents(response.roster.map(item => item.student));
          setLoadedRosterClassId(classSectionId);
          setError(null);
        }
      } catch (loadError) {
        if (active) {
          setStudents([]);
          setLoadedRosterClassId(classSectionId);
          setError(loadError instanceof Error ? loadError.message : 'Could not load this class roster.');
        }
      }
    }

    void loadRoster();
    return () => {
      active = false;
    };
  }, [classSectionId]);

  function setClassSectionId(id: string) {
    setClassSectionIdState(id);
    setStudents([]);
    setError(null);
  }

  return {
    classes,
    classSectionId,
    setClassSectionId,
    students,
    loadingClasses,
    loadingStudents,
    error,
  };
}
