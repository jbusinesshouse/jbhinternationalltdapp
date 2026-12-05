import { useUser } from "@/context/UserContext";
import { fetchMyProfile, patchMyProfile } from "@/lib/catalogApi";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

export const useProfile = () => {
  const { session, loading: authLoading } = useUser();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!session) {
        setProfile(null);
        setLoading(false);
        return;
      }

      // A silent refresh shows no spinner and keeps the last good profile
      // if the request fails.
      if (!opts?.silent) setLoading(true);
      try {
        const res = await fetchMyProfile();
        setProfile(res.profile);
      } catch {
        if (!opts?.silent) setProfile(null);
      }
      setLoading(false);
    },
    [session]
  );

  useEffect(() => {
    if (authLoading) return;
    fetchProfile();
  }, [authLoading, fetchProfile]);

  const updateName = async (full_name: string) => {
    const res = await patchMyProfile({ full_name });
    if (res.profile) setProfile(res.profile);
    else setProfile((prev: any) => ({ ...prev, full_name }));
  };

  return { profile, loading: authLoading || loading, updateName, refetch: fetchProfile };
};

/**
 * useProfile that also re-reads the profile quietly whenever the screen regains
 * focus. Tab screens stay mounted, so without this an admin change (account
 * type, wholesale approval, freeze) would only show after an app restart.
 */
export const useFocusedProfile = () => {
  const state = useProfile();
  const { refetch } = state;
  const firstFocus = useRef(true);

  useFocusEffect(
    useCallback(() => {
      // The mount fetch already covers the first focus.
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void refetch({ silent: true });
    }, [refetch])
  );

  return state;
};
