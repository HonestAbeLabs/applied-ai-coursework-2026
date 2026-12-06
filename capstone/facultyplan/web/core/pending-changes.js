'use client';
import { useEffect } from 'react';
/** Editor values are JSON data; opening an unchanged editor is not an edit. */
export function hasUnappliedChanges(value, initialFingerprint) {
    return value != null && JSON.stringify(value) !== initialFingerprint;
}
/** One coordinator prevents duplicate prompts when several draft owners exist. */
export function createPendingChangesProtection(target, confirmLeave) {
    const owners = new Map();
    let switchCommitted = false;
    const pending = () => [...owners.values()].filter((owner) => owner.dirty);
    const saving = () => [...owners.values()].filter((owner) => owner.saving);
    const warn = (event) => {
        if (!switchCommitted && (pending().length > 0 || saving().length > 0)) {
            event.preventDefault();
            // Safari and older browser engines still require returnValue.
            // oxlint-disable-next-line typescript/no-deprecated
            event.returnValue = '';
        }
    };
    const confirmNavigation = (event) => {
        if (event.defaultPrevented)
            return;
        const action = event.type === 'facultyplan:before-sign-out'
            ? 'sign out'
            : 'switch departments';
        const inProgress = saving();
        if (inProgress.length) {
            event.preventDefault();
            for (const owner of inProgress)
                owner.onBlocked?.(`Please wait for the current save to finish before you ${action}.`);
            return;
        }
        const changes = pending();
        if (changes.length &&
            !confirmLeave(`Discard unsaved changes in ${Array.from(new Set(changes.map((owner) => owner.label))).join(' and ')} and ${action}?`))
            event.preventDefault();
    };
    const markCommitted = () => {
        switchCommitted = true;
    };
    return {
        register(owner) {
            const key = Symbol('pending-changes');
            if (owners.size === 0) {
                switchCommitted = false;
                target.addEventListener('beforeunload', warn);
                target.addEventListener('facultyplan:before-department-change', confirmNavigation);
                target.addEventListener('facultyplan:before-sign-out', confirmNavigation);
                target.addEventListener('facultyplan:department-change-committed', markCommitted);
                target.addEventListener('facultyplan:sign-out-committed', markCommitted);
            }
            owners.set(key, owner);
            return () => {
                owners.delete(key);
                if (owners.size === 0) {
                    target.removeEventListener('beforeunload', warn);
                    target.removeEventListener('facultyplan:before-department-change', confirmNavigation);
                    target.removeEventListener('facultyplan:before-sign-out', confirmNavigation);
                    target.removeEventListener('facultyplan:department-change-committed', markCommitted);
                    target.removeEventListener('facultyplan:sign-out-committed', markCommitted);
                }
            };
        },
    };
}
let browserProtection;
export function usePendingChangesProtection({ dirty, saving = false, label, onBlocked, }) {
    useEffect(() => {
        browserProtection ??= createPendingChangesProtection(window, (message) => window.confirm(message));
        return browserProtection.register({ dirty, saving, label, onBlocked });
    }, [dirty, saving, label, onBlocked]);
}
