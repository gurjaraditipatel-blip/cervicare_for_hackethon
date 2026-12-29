import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  StyleSheet,
  Alert,
} from 'react-native';
import { COLORS, RADIUS, formatDateTime } from '../theme';
import { ScreenHeader, Card, Badge, EmptyState } from '../components/UI';
import {
  getConversations,
  getMessageThread,
  sendMessage,
  getDoctors,
} from '../services/api';

export default function Messages({ onBack, role = 'patient', initialCounterpart = null }) {
  const [conversations, setConversations] = useState([]);
  const [allDoctors, setAllDoctors] = useState([]);
  const [activeChat, setActiveChat] = useState(initialCounterpart);
  const [thread, setThread] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const loadConversations = async () => {
    try {
      const convs = await getConversations();
      setConversations(Array.isArray(convs) ? convs : []);
      if (role === 'patient') {
        const docs = await getDoctors().catch(() => []);
        setAllDoctors(Array.isArray(docs) ? docs : []);
      }
    } catch (err) {
      Alert.alert('Messages', err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadThread = async (chat) => {
    try {
      const msgs = await getMessageThread({
        doctorId: role === 'patient' ? chat.doctor_id : undefined,
        patientId: role === 'doctor' ? chat.patient_id : undefined,
      });
      setThread(Array.isArray(msgs) ? msgs : []);
    } catch (err) {
      Alert.alert('Chat Error', err.message);
    }
  };

  useEffect(() => {
    if (initialCounterpart) {
      setLoading(false);
      loadThread(initialCounterpart);
    } else {
      loadConversations();
    }
  }, []);

  const openChat = (chat) => {
    setActiveChat(chat);
    setThread([]);
    loadThread(chat);
  };

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || !activeChat) return;
    try {
      setSending(true);
      await sendMessage({
        doctor_id: role === 'patient' ? activeChat.doctor_id : undefined,
        patient_id: role === 'doctor' ? activeChat.patient_id : undefined,
        body: text,
      });
      setDraft('');
      loadThread(activeChat);
    } catch (err) {
      Alert.alert('Send Failed', err.message);
    } finally {
      setSending(false);
    }
  };

  if (activeChat) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <ScreenHeader
          title={activeChat.counterpart_name || 'Conversation'}
          subtitle={activeChat.counterpart_detail || 'Secure persistent message thread'}
          onBack={() => {
            setActiveChat(null);
            loadConversations();
          }}
          color={role === 'doctor' ? COLORS.teal : COLORS.purple}
        />

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 90 }}>
          {thread.length === 0 ? (
            <EmptyState
              icon="💬"
              title="No messages yet"
              message="Start the conversation below. Messages are stored securely in PostgreSQL."
            />
          ) : (
            thread.map((m) => (
              <View
                key={m.id}
                style={[styles.bubble, m.is_mine ? styles.bubbleMine : styles.bubbleOther]}
              >
                <Text style={[styles.bubbleText, m.is_mine && { color: '#FFFFFF' }]}>
                  {m.body}
                </Text>
                <Text style={[styles.bubbleTime, m.is_mine && { color: 'rgba(255,255,255,0.8)' }]}>
                  {formatDateTime(m.created_at)}
                </Text>
              </View>
            ))
          )}
        </ScrollView>

        <View style={styles.composer}>
          <TextInput
            style={styles.composerInput}
            placeholder="Write a message..."
            placeholderTextColor={COLORS.textLight}
            value={draft}
            onChangeText={setDraft}
            multiline
          />
          <TouchableOpacity
            style={[styles.sendBtn, sending && { opacity: 0.6 }]}
            onPress={handleSend}
            disabled={sending}
          >
            <Text style={styles.sendText}>Send</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title="Communication"
        subtitle={
          role === 'doctor'
            ? 'Secure chat with your authorized patients'
            : 'Message your gynecologists securely'
        }
        onBack={onBack}
        color={role === 'doctor' ? COLORS.teal : COLORS.purple}
      />

      <ScrollView contentContainerStyle={{ padding: 16 }}>
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.purple} style={{ marginTop: 30 }} />
        ) : (
          <>
            {conversations.length === 0 ? (
              <EmptyState
                icon="💬"
                title="No active conversations"
                message={
                  role === 'patient'
                    ? 'Select a doctor below or book an appointment to start messaging.'
                    : 'Patients who book appointments with you will appear here.'
                }
              />
            ) : (
              conversations.map((c) => (
                <TouchableOpacity key={`${c.patient_id}-${c.doctor_id}`} onPress={() => openChat(c)}>
                  <Card>
                    <View style={styles.convoRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.convoName}>{c.counterpart_name}</Text>
                        <Text style={styles.convoSub}>{c.counterpart_detail}</Text>
                        <Text style={styles.convoLast} numberOfLines={1}>
                          {c.last_message || 'Tap to send first message'}
                        </Text>
                      </View>
                      {c.unread_count > 0 && (
                        <Badge
                          label={`${c.unread_count} new`}
                          bg={COLORS.primary}
                          color="#FFFFFF"
                        />
                      )}
                    </View>
                  </Card>
                </TouchableOpacity>
              ))
            )}

            {role === 'patient' && allDoctors.length > 0 && (
              <>
                <Text style={styles.sectionHeading}>Start New Chat with a Doctor</Text>
                {allDoctors.map((d) => (
                  <TouchableOpacity
                    key={d.doctor_id}
                    onPress={() =>
                      openChat({
                        doctor_id: d.doctor_id,
                        counterpart_name: `Dr. ${d.name}`,
                        counterpart_detail: d.specialization,
                      })
                    }
                  >
                    <Card>
                      <Text style={styles.convoName}>Dr. {d.name}</Text>
                      <Text style={styles.convoSub}>
                        {d.specialization} • {d.location || 'Location N/A'}
                      </Text>
                    </Card>
                  </TouchableOpacity>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  convoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  convoName: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  convoSub: { fontSize: 12, color: COLORS.teal, marginTop: 2, fontWeight: '600' },
  convoLast: { fontSize: 13, color: COLORS.textMuted, marginTop: 5 },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginTop: 18, marginBottom: 10 },
  bubble: {
    maxWidth: '82%',
    padding: 12,
    borderRadius: RADIUS.md,
    marginBottom: 10,
  },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: COLORS.primary },
  bubbleOther: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubbleText: { fontSize: 14, color: COLORS.text, lineHeight: 20 },
  bubbleTime: { fontSize: 10, color: COLORS.textMuted, marginTop: 5, textAlign: 'right' },
  composer: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
    alignItems: 'center',
  },
  composerInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    maxHeight: 90,
    color: COLORS.text,
  },
  sendBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: RADIUS.sm,
  },
  sendText: { color: '#FFFFFF', fontWeight: '800' },
});
