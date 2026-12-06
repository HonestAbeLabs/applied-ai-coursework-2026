export function isMatchReady(profile) {
    return (profile.activeStatus === 'active' &&
        profile.employmentType !== 'Needs Review' &&
        profile.maximumLevel !== 'Needs Review' &&
        profile.programs.length > 0 &&
        profile.approvedCourses.length > 0);
}
export function needsMatchingReview(profile) {
    return profile.activeStatus !== 'inactive' && !isMatchReady(profile);
}
