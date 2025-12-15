import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export interface ProjectsPageProvider {
  id: string;
  user_id: string;
  provider_type: 'talent' | 'team' | 'agency';
  name: string;
  title_or_type: string;
  category: string;
  avatar_url: string | null;
  description: string | null;
  work_location: 'remote' | 'on-site' | 'hybrid' | 'flexible';
  optional_location: string | null;
  services: string[];
  hourly_rate?: number;
  starting_rate?: number;
  team_size?: number;
  rating: number;
  reviews_count: number;
  completed_projects: number;
  response_time: string;
  status: 'draft' | 'published' | 'archived';
  created_at: string;
  updated_at: string;
}

export function useProjectsPageProviders() {
  const { user } = useAuth();
  const [providers, setProviders] = useState<ProjectsPageProvider[]>([]);
  const [userProviders, setUserProviders] = useState<ProjectsPageProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch all published providers
  const fetchAllProviders = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const { data, error: err } = await supabase
        .from('projects_page_providers')
        .select('*')
        .eq('status', 'published')
        .order('created_at', { ascending: false });

      if (err) throw err;
      setProviders(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch providers');
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch user's own providers
  const fetchUserProviders = useCallback(async () => {
    if (!user?.id) return;

    try {
      const { data, error: err } = await supabase
        .from('projects_page_providers')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (err) throw err;
      setUserProviders(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch your providers');
    }
  }, [user?.id]);

  // Create new provider
  const createProvider = useCallback(
    async (provider: Omit<ProjectsPageProvider, 'id' | 'user_id' | 'created_at' | 'updated_at'>) => {
      if (!user?.id) throw new Error('User not authenticated');

      try {
        const { data, error: err } = await supabase
          .from('projects_page_providers')
          .insert([
            {
              user_id: user.id,
              ...provider,
            },
          ])
          .select()
          .single();

        if (err) throw err;

        // Update local state
        setUserProviders((prev) => [data, ...prev]);

        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to create provider';
        setError(message);
        throw err;
      }
    },
    [user?.id]
  );

  // Update provider
  const updateProvider = useCallback(
    async (id: string, updates: Partial<ProjectsPageProvider>) => {
      if (!user?.id) throw new Error('User not authenticated');

      try {
        const { data, error: err } = await supabase
          .from('projects_page_providers')
          .update(updates)
          .eq('id', id)
          .eq('user_id', user.id)
          .select()
          .single();

        if (err) throw err;

        // Update local state
        setUserProviders((prev) =>
          prev.map((p) => (p.id === id ? { ...p, ...updates } : p))
        );

        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to update provider';
        setError(message);
        throw err;
      }
    },
    [user?.id]
  );

  // Delete provider
  const deleteProvider = useCallback(
    async (id: string) => {
      if (!user?.id) throw new Error('User not authenticated');

      try {
        const { error: err } = await supabase
          .from('projects_page_providers')
          .delete()
          .eq('id', id)
          .eq('user_id', user.id);

        if (err) throw err;

        // Update local state
        setUserProviders((prev) => prev.filter((p) => p.id !== id));
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to delete provider';
        setError(message);
        throw err;
      }
    },
    [user?.id]
  );

  // Publish provider (change status to published)
  const publishProvider = useCallback(
    async (id: string) => {
      return updateProvider(id, { status: 'published' });
    },
    [updateProvider]
  );

  useEffect(() => {
    fetchAllProviders();
    if (user?.id) {
      fetchUserProviders();
    }
  }, [user?.id, fetchAllProviders, fetchUserProviders]);

  return {
    providers,
    userProviders,
    loading,
    error,
    fetchAllProviders,
    fetchUserProviders,
    createProvider,
    updateProvider,
    deleteProvider,
    publishProvider,
  };
}
