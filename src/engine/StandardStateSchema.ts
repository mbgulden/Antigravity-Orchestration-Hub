export interface StandardToolCall {
    /** Unique identifier for this specific tool execution */
    id: string;
    /** The registered name of the tool (mapped from BoltOnRegistry boundaries typically) */
    name: string;
    /** The serialized argument parameters mapped natively from strings matching JSON schemas */
    arguments: Record<string, any>;
    /** Plain-text result sequence output after completion */
    result?: string;
    /** System binary mapping denoting successful functional run completion */
    success?: boolean;
}

export interface StandardStateMessage {
    /** Generalized role mapping standardizing across gemini/openai formats */
    role: 'system' | 'user' | 'assistant' | 'tool';
    /** The standard textual content of the message sequence block */
    content: string;
    /** Arrays representing tools spun from this message interaction optionally */
    toolCalls?: StandardToolCall[];
    /** Unix Epoch timestamp denoting message emission/reception */
    timestamp: number;
}

export interface ExecutionNodeState {
    /** Specific UUID or unique logical mapping (e.g. Jules-Scout-94) isolating the context execution map */
    executionId: string;
    /** Bound root VS Code Extension Conversation ID mapping parent states structurally */
    parentConversationId: string;
    /** Explicit string mapping execution provider (gemini-1.5-pro versus jules-cloud versus local llama3) */
    providerIdentity: string;
    /** Complete trace sequence modeled strictly generically */
    messages: StandardStateMessage[];
    /** Current status flag bounding execution mapping generically */
    status: 'pending' | 'running' | 'halted' | 'resolved';
}
