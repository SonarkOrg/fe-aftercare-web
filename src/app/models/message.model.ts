export type MessageSender = 'PATIENT' | 'STAFF';

/** Context of a message: a follow-up or an appointment (both null = legacy, no context). */
export interface MessageSendRequest { body: string; followUpId?: number; appointmentId?: number }
export interface MarkReadRequest { upToId: number }

export interface Message {
  id: number; patientId: number; sender: MessageSender; senderName: string | null; body: string;
  sentAt: string; readByStaffAt: string | null; readByPatientAt: string | null;
  followUpId: number | null; appointmentId: number | null;
}

/** A follow-up or appointment a staff message can belong to; `open` = a patient link that opens the thread is usable now. */
export interface MessageContext {
  kind: 'FOLLOW_UP' | 'APPOINTMENT'; id: number; specialty: string | null; scheduledAt: string | null; open: boolean;
}

export interface Thread {
  patientId: number; messagingOpen: boolean; messagingOpenUntil: string | null;
  items: Message[]; hasMore: boolean;
  /** Absent on payloads from before A-44. */
  contexts?: MessageContext[];
}

export interface Conversation {
  patientId: number; patientFirstName: string; patientLastName: string;
  lastMessageAt: string; lastMessagePreview: string; lastSender: MessageSender;
  unreadCount: number; messagingOpen: boolean;
}

export interface UnreadCount { unreadMessages: number; conversations: number }

export interface PublicMessage {
  id: number; sender: MessageSender; senderName: string | null; body: string; sentAt: string; seen: boolean;
}

export interface PublicThread {
  clinicName: string; clinicPhone: string | null; items: PublicMessage[]; hasMore: boolean; unreadCount: number;
}

/** Count-only answer of GET /api/public/q/{code}/messages/unread-count. */
export interface PublicUnreadCount { unreadCount: number }
