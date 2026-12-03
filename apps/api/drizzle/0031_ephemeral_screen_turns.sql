-- Screen nodes live only in the current request. No model-derived screen speech is conversation history.
ALTER TABLE agent_runtime.turns ADD COLUMN ephemeral_screen boolean NOT NULL DEFAULT false;
