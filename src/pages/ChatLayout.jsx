import { useEffect, useState } from 'react'
import { Outlet, useMatch, useOutletContext } from 'react-router-dom'
import { MessagesSquare, SquarePen } from 'lucide-react'
import { ChatProvider, useChat } from '../context/ChatContext'
import { PresenceProvider } from '../context/PresenceContext'
import { CallProvider, useCall } from '../context/CallContext'
import { APP_NAME } from '../lib/app'
import ConversationList from '../components/chat/ConversationList'
import CallOverlay from '../components/chat/CallOverlay'
import NewConversationModal from '../components/chat/NewConversationModal'
import '../chat.css'

export default function ChatLayout() {
  return <ChatProvider><PresenceProvider><CallProvider><Shell /></CallProvider></PresenceProvider></ChatProvider>
}

function Shell() {
  const hasChat = !!useMatch('/c/:conversationId')
  const { conversations } = useChat()
  const { call, incoming } = useCall()
  const [modal, setModal] = useState(null)   // 'direct' | 'group' | null
  const [infoOpen, setInfoOpen] = useState(() => window.innerWidth >= 1200)

  // Total des non lus dans le titre de l'onglet
  const unread = conversations.reduce((n, c) => n + (c.is_archived ? 0 : Number(c.unread_count)), 0)
  useEffect(() => {
    document.title = incoming ? `Appel entrant · ${call.peer.name}` : unread > 0 ? `(${unread}) ${APP_NAME}` : APP_NAME
  }, [unread, incoming, call?.peer?.name])

  return (
    <div className={`chat-app ${hasChat ? 'has-chat' : ''}`}>
      <ConversationList onNew={setModal} />
      <main className="chat-main"><Outlet context={{ infoOpen, setInfoOpen, openNew: setModal }} /></main>
      <CallOverlay />
      {modal && <NewConversationModal mode={modal} onClose={() => setModal(null)} />}
    </div>
  )
}

export function EmptyChat() {
  const { openNew } = useOutletContext()
  return (
    <section className="thread empty-chat">
      <div>
        <span className="hero-icon"><MessagesSquare size={30} /></span>
        <h3>Vos messages</h3>
        <p>Sélectionnez une discussion ou démarrez-en une nouvelle.</p>
        <button className="btn primary" onClick={() => openNew('direct')}><SquarePen size={16} /> Nouveau message</button>
      </div>
    </section>
  )
}
