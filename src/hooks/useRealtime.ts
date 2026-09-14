import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { RealtimeEvent } from '@/types';

/**
 * Subscribes to org-scoped realtime events when running on Supabase.
 * In demo mode the provider already refreshes via polling; this hook exposes
 * a live/offline indicator for the UI.
 */
export function useRealtime(organizationId: string | undefined, onEvent?: (e: RealtimeEvent) => void) {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!organizationId || !supabase) {
      setConnected(false);
      return;
    }
    const client = supabase;
    const channel = client
      .channel(`org-${organizationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'timeline_events', filter: `organization_id=eq.${organizationId}` },
        (payload: { new: unknown }) => onEvent?.({ kind: 'timeline', event: payload.new as never }),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `organization_id=eq.${organizationId}` },
        (payload: { new: unknown }) => onEvent?.({ kind: 'notification', event: payload.new as never }),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'projects', filter: `organization_id=eq.${organizationId}` },
        (payload: { new: unknown }) => onEvent?.({ kind: 'project', event: payload.new as never }),
      )
      .subscribe((status: string) => setConnected(status === 'SUBSCRIBED'));

    return () => {
      void client.removeChannel(channel);
    };
  }, [organizationId, onEvent]);

  return { connected };
}

/** Online/offline connectivity for the offline queue UI. */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
