import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from 'react-native';
import { COLORS, formatDateTime } from '../theme';
import { ScreenHeader, Card, EmptyState, SecondaryButton, Badge } from '../components/UI';
import {
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../services/api';

export default function Notifications({ onBack, color = COLORS.primary }) {
  const [data, setData] = useState({ unread_count: 0, notifications: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const res = await getMyNotifications();
      setData(res);
    } catch (err) {
      Alert.alert('Notifications', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRead = async (id) => {
    try {
      await markNotificationRead(id);
      load();
    } catch {}
  };

  const handleReadAll = async () => {
    try {
      await markAllNotificationsRead();
      load();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="Notifications"
        subtitle={`${data.unread_count || 0} unread updates`}
        onBack={onBack}
        color={color}
      />

      <ScrollView
        contentContainerStyle={{ padding: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
      >
        {data.unread_count > 0 && (
          <SecondaryButton
            title="Mark All as Read"
            color={color}
            style={{ marginBottom: 12 }}
            onPress={handleReadAll}
          />
        )}

        {loading ? (
          <ActivityIndicator size="large" color={color} style={{ marginTop: 30 }} />
        ) : data.notifications.length === 0 ? (
          <EmptyState
            icon="🔔"
            title="You are all caught up"
            message="Appointment updates, new records, messages, and service updates will show up here."
          />
        ) : (
          data.notifications.map((n) => (
            <TouchableOpacity key={n.id} onPress={() => !n.is_read && handleRead(n.id)}>
              <Card
                style={!n.is_read ? { borderLeftWidth: 4, borderLeftColor: color } : undefined}
              >
                <View style={styles.topRow}>
                  <Text style={styles.title}>{n.title}</Text>
                  {!n.is_read && <Badge label="New" bg={COLORS.primaryLight} color={COLORS.primaryDark} />}
                </View>
                <Text style={styles.body}>{n.body}</Text>
                <Text style={styles.date}>{formatDateTime(n.created_at)}</Text>
              </Card>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '800', color: COLORS.text, flex: 1 },
  body: { fontSize: 13, color: COLORS.textMuted, marginTop: 5, lineHeight: 19 },
  date: { fontSize: 11, color: COLORS.textLight, marginTop: 7 },
});
