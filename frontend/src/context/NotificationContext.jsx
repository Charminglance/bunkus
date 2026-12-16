import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { notificationAPI } from '../api';
import { useAuth } from './AuthContext';

const NotificationContext = createContext(null);

export const NotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount]     = useState(0);
  const [panelOpen, setPanelOpen]         = useState(false);
  const [loading, setLoading]             = useState(false);
  const pollRef = useRef(null);

  const fetchCount = useCallback(async () => {
    if (!user) return;
    try {
      const res = await notificationAPI.count();
      setUnreadCount(res.data.count || 0);
    } catch {}
  }, [user]);

  const fetchAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await notificationAPI.list({ limit: 30 });
      setNotifications(res.data.data || []);
      setUnreadCount(res.data.unreadCount || 0);
    } catch {}
    finally { setLoading(false); }
  }, [user]);

  // Poll every 30 seconds for new notifications
  useEffect(() => {
    if (!user) return;
    fetchCount();
    pollRef.current = setInterval(fetchCount, 30000);
    return () => clearInterval(pollRef.current);
  }, [user, fetchCount]);

  const openPanel = () => { setPanelOpen(true); fetchAll(); };
  const closePanel = () => setPanelOpen(false);

  const markRead = async (id) => {
    await notificationAPI.markRead(id);
    setNotifications(n => n.map(x => x._id === id ? { ...x, read: true } : x));
    setUnreadCount(c => Math.max(0, c - 1));
  };

  const markAll = async () => {
    await notificationAPI.markAll();
    setNotifications(n => n.map(x => ({ ...x, read: true })));
    setUnreadCount(0);
  };

  const deleteOne = async (id) => {
    await notificationAPI.delete(id);
    setNotifications(n => n.filter(x => x._id !== id));
  };

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, panelOpen, loading, openPanel, closePanel, markRead, markAll, deleteOne }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => useContext(NotificationContext);
