import { NODE_PREFIX, type ChatbotMessage, type EquipmentNodeType } from '@/types/ma.types';
import { Button } from 'primereact/button';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { useChatbot } from './useChatbot';
import './Chatbot.scss';

function typeClass(nodeType: EquipmentNodeType) {
  return `ma-type ma-type--${NODE_PREFIX[nodeType].toLowerCase()}`;
}

function MessageBubble({
  message,
  canGoBack,
  streaming,
  interactive,
  onPick,
  onBack,
  onClear,
}: {
  message: ChatbotMessage;
  canGoBack: boolean;
  streaming: boolean;
  interactive: boolean;
  onPick: (id: string, name: string) => void;
  onBack: () => void;
  onClear: () => void;
}) {
  const revealed = message.revealedCount ?? 0;
  const visibleChoices = (message.choices ?? []).slice(0, revealed);
  const showChoices = visibleChoices.length > 0 || message.showActions;
  const locked = streaming || !interactive;
  const isStepList = visibleChoices.length > 0 && visibleChoices.every((choice) => choice.nodeType === 'Step');

  return (
    <article
      className={`ma-chat-msg ma-chat-msg--${message.role}${showChoices ? ' ma-chat-msg--choices' : ''}`}
    >
      <span className="ma-chat-msg__avatar" aria-hidden="true">
        <i className={`pi ${message.role === 'assistant' ? 'pi-comments' : 'pi-user'}`} />
      </span>
      <div className="ma-chat-msg__body">
        {message.text ? <p className="ma-chat-msg__text">{message.text}</p> : null}
        {message.details && (message.details.description || message.details.attributes.length > 0) ? (
          <div className="ma-chat-card">
            {message.details.description ? <p>{message.details.description}</p> : null}
            {message.details.attributes.length ? (
              <dl>
                {message.details.attributes.map((attribute) => (
                  <div key={attribute.id}>
                    <dt>{attribute.name || 'Attribute'}</dt>
                    <dd>{attribute.value || '—'}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        ) : null}
        {showChoices ? (
          <div className={`ma-chat-choices${isStepList ? ' ma-chat-choices--steps' : ' ma-chat-choices--grid'}`}>
            {visibleChoices.map((choice, index) => (
              <button
                key={choice.id}
                type="button"
                className={`ma-chat-chip${isStepList ? ' ma-chat-chip--step' : ' ma-chat-chip--option'}`}
                disabled={locked}
                title={choice.name}
                onClick={() => onPick(choice.id, choice.name)}
              >
                {isStepList ? <span className="ma-chat-step-num">{index + 1}</span> : null}
                <span className={typeClass(choice.nodeType)}>{NODE_PREFIX[choice.nodeType]}</span>
                <span>{choice.name}</span>
              </button>
            ))}
            {message.showActions ? (
              <div className="ma-chat-choices__actions">
                <button
                  type="button"
                  className="ma-chat-chip ma-chat-chip--back"
                  disabled={locked || !canGoBack}
                  onClick={onBack}
                >
                  <i className="pi pi-arrow-left" />
                  Back
                </button>
                <button
                  type="button"
                  className="ma-chat-chip ma-chat-chip--clear"
                  disabled={locked}
                  onClick={onClear}
                >
                  <i className="pi pi-refresh" />
                  Clear
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

export default function Chatbot() {
  const state = useChatbot();

  return (
    <section className="ma-chatbot-root master-screen">
      <header className="page-header">
        <div className="page-header__icon">
          <i className="pi pi-comments" />
        </div>
        <div className="page-header__text">
          <h1>Maintenance Chatbot</h1>
          <p>Walk the equipment tree like a guided diagnostic conversation.</p>
        </div>
        <div className="page-header__actions">
          <div className="count-tab" title="Equipment available to diagnose">
            <span className="count-tab__icon">
              <i className="pi pi-box" />
            </span>
            <div className="count-tab__meta">
              <span className="count-tab__label">Equipment</span>
              <strong className="count-tab__value">
                {state.loadingList ? '…' : state.totalEquipment.toLocaleString()}
              </strong>
            </div>
          </div>
        </div>
      </header>

      <div className="ma-chatbot-workspace">
        <section className="panel ma-pane ma-pane--equip">
          <div className="panel-header ma-chatbot-equip-header">
            <div className="panel-title">
              <h2>Equipment</h2>
              <span className="ma-node-count">{state.totalEquipment.toLocaleString()}</span>
            </div>
            <Dropdown
              value={state.selectedEquipmentId}
              options={state.equipmentChoices}
              onChange={(event) => {
                if (typeof event.value === 'string' && event.value) {
                  state.selectEquipment(event.value);
                }
              }}
              placeholder="Select equipment"
              appendTo={document.body}
            />
          </div>
          <div className="ma-pane__body">
            <span className="search-box ma-search">
              <i className="pi pi-search" />
              <input
                type="search"
                placeholder="Search equipment..."
                value={state.search}
                onChange={(event) => state.setSearch(event.target.value)}
              />
            </span>
            <div className="ma-chatbot-equip-scroll">
              {state.loadingList ? <p className="ma-empty">Loading equipment...</p> : null}
              {!state.loadingList && !state.items.length ? (
                <p className="ma-empty">
                  {state.search.trim()
                    ? 'No equipment matches this search.'
                    : 'No equipment yet. Add a tree in Repository Builder.'}
                </p>
              ) : null}
              {state.items.map((item) => (
                <button
                  key={item.equipmentId}
                  type="button"
                  className={`ma-chatbot-equip${state.selectedEquipmentId === item.equipmentId ? ' is-selected' : ''}`}
                  onClick={() => state.selectEquipment(item.equipmentId)}
                >
                  <span className="ma-type ma-type--eqp">EQP</span>
                  <span className="ma-chatbot-equip__meta">
                    <span className="ma-chatbot-equip__name" title={item.equipmentName}>
                      {item.equipmentName}
                    </span>
                    <span className="ma-chatbot-equip__id">{item.equipmentId}</span>
                  </span>
                  <span className="ma-chatbot-equip__count">{item.nodeCount}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="panel ma-pane ma-pane--chat">
          <div className="panel-header">
            <div className="panel-title">
              <h2>Diagnostic chat</h2>
            </div>
            {state.path.length ? (
              <p className="ma-chatbot-path" title={state.path.map((node) => node.name).join(' / ')}>
                {state.path.map((node) => node.name).join(' / ')}
              </p>
            ) : null}
          </div>
          <div className="ma-chatbot-thread" ref={state.threadRef}>
            {state.loadingTree && !state.messages.length && !state.typing ? (
              <p className="ma-empty">Opening this equipment...</p>
            ) : null}
            {!state.loadingList && !state.selectedEquipment && !state.loadingTree ? (
              <div className="ma-chatbot-empty">
                <i className="pi pi-comments" />
                <p>Select an equipment on the left to start a diagnostic chat.</p>
              </div>
            ) : null}
            {state.messages.map((message, index) => (
              <MessageBubble
                key={message.id}
                message={message}
                canGoBack={state.canGoBack}
                streaming={state.streaming}
                interactive={index === state.messages.length - 1 && message.role === 'assistant'}
                onPick={(id, name) => void state.pickNode(id, name)}
                onBack={() => void state.goBack()}
                onClear={() => void state.clearChat()}
              />
            ))}
            {state.typing ? (
              <article className="ma-chat-msg ma-chat-msg--assistant">
                <span className="ma-chat-msg__avatar" aria-hidden="true">
                  <i className="pi pi-comments" />
                </span>
                <div className="ma-chat-msg__body">
                  <div className="ma-chat-typing" aria-label="Assistant is typing">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </article>
            ) : null}
            {state.userTyping && !state.typing ? (
              <article className="ma-chat-msg ma-chat-msg--user">
                <span className="ma-chat-msg__avatar" aria-hidden="true">
                  <i className="pi pi-user" />
                </span>
                <div className="ma-chat-msg__body">
                  <div className="ma-chat-typing ma-chat-typing--user" aria-label="You are typing">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </article>
            ) : null}
          </div>
          <footer className="ma-chatbot-composer">
            <div className={`ma-chatbot-composer__field${state.userTyping ? ' is-typing' : ''}`}>
              <InputText
                ref={state.composerRef}
                value={state.draft}
                disabled={state.streaming || !state.selectedEquipment}
                placeholder={state.canGoBack ? 'Type a name, Back, or Clear' : 'Type a name from the list'}
                onChange={(event) => state.setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void state.sendDraft();
                  }
                }}
              />
              {state.userTyping ? (
                <span className="ma-chatbot-composer__typing" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              ) : null}
            </div>
            <Button
              icon="pi pi-send"
              aria-label="Send"
              title="Send"
              disabled={state.streaming || !state.draft.trim() || !state.selectedEquipment}
              onClick={() => void state.sendDraft()}
            />
          </footer>
        </section>
      </div>
    </section>
  );
}
