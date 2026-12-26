import React, { createContext, useContext, useState, useCallback } from 'react';
import { useWebSocket } from '../hooks/useWebSocket';

const NotificationContext = createContext(null);

const INITIAL_NOTIFICATIONS = [
  {
    id: 'n1',
    type: 'allocation',
    title: 'New Batch Claimed',
    message: 'Helping Hands NGO requested 45 meals of Veg Biryani.',
    timestamp: new Date(Date.now() - 120000).toISOString(),
    read: false
  },
  {
    id: 'n2',
    type: 'otp',
    title: 'Pickup OTP Generated',
    message: 'Your handover OTP for Assorted Bakery Packs is #4821.',
    timestamp: new Date(Date.now() - 600000).toISOString(),
    read: false
  },
  {
    id: 'n3',
    type: 'expiry',
    title: 'Batch Expiring Soon',
    message: 'Dal Tadka batch expires in less than 45 minutes.',
    timestamp: new Date(Date.now() - 1800000).toISOString(),
    read: true
  }
];

export const NotificationProvider = ({ children }) => {
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [toasts, setToasts] = useState([]);

  const addNotification = useCallback((notif) => {
    const newNotif = {
      id: 'n_' + Date.now(),
      read: false,
      timestamp: new Date().toISOString(),
      ...notif
    };
    setNotifications(prev => [newNotif, ...prev]);
    
    // Add to toasts
    setToasts(prev => [...prev, newNotif]);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const markAsRead = useCallback((id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  }, []);

  const triggerDemoAlert = useCallback(() => {
    const sampleAlerts = [
      { type: 'allocation', title: 'New Surplus Matched', message: 'CP-SAT optimizer assigned 60 meals of Steamed Rice to Shelter Hope.' },
      { type: 'otp', title: 'Handover Confirmed', message: 'Batch #b2 pickup verified successfully via OTP.' },
      { type: 'expiry', title: 'Urgent Expiry Alert', message: 'Fresh fruit crates expire in 30 minutes.' },
      { type: 'system', title: 'Fairness Engine Rerun', message: 'Gini coefficient optimized down to 0.17.' }
    ];
    const randomAlert = sampleAlerts[Math.floor(Math.random() * sampleAlerts.length)];
    addNotification(randomAlert);
  }, [addNotification]);

  // Connect WebSocket
  const { status: wsStatus } = useWebSocket((msg) => {
    if (msg && msg.title && msg.message) {
      addNotification(msg);
    }
  });

  const unreadCount = notifications.filter(n => !n.read).length;

  const value = {
    notifications,
    toasts,
    unreadCount,
    wsStatus,
    markAsRead,
    markAllRead,
    dismissToast,
    triggerDemoAlert,
    addNotification
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
