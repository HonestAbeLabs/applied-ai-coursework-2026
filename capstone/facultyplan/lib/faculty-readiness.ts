import type { FacultyProfile } from './faculty-profile-data';

export function isMatchReady(profile: FacultyProfile) {
  return (
    profile.activeStatus === 'active' &&
    profile.employmentType !== 'Needs Review' &&
    profile.maximumLevel !== 'Needs Review' &&
    profile.programs.length > 0 &&
    profile.approvedCourses.length > 0
  );
}

export function needsMatchingReview(profile: FacultyProfile) {
  return profile.activeStatus !== 'inactive' && !isMatchReady(profile);
}
