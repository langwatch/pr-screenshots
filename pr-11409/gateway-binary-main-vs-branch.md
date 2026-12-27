Gateway binary from main vs from this branch at 5ea06864aed72a173054854ec58969dad8d395c4, against a local stand-in provider. No real model was called.

| Provider | Route | Case | Before (main) | After (branch) | Whole body same (normalised) |
|---|---|---|---|---|---|
| OpenAI | /v1/chat/completions | whole | 200, [DONE], 0.1s, spend success 20/5 | 200, [DONE], 0.1s, spend success 20/5 | identical |
| OpenAI | /v1/chat/completions | cut | 200, [DONE], 0.1s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 0/0 |  |
| OpenAI | /v1/chat/completions | empty | 200, [DONE], 0.0s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| OpenAI | /v1/responses | whole | 200, [DONE], 0.2s, spend success 20/5 | 200, [DONE], 0.2s, spend success 20/5 | identical |
| OpenAI | /v1/responses | cut | 200, [DONE], 0.2s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.2s, spend failed provider_error/502 0/0 |  |
| OpenAI | /v1/responses | empty | -, timeout, 45.0s, spend failed provider_error/502 0/0 | 502, http_error provider_error provider_error: the provider closed the stream before i..., 0.0s, spend failed provider_error/502 0/0 |  |
| OpenAI | /v1/messages | whole | 200, final message_stop, 0.1s, spend success 20/5 | 200, final message_stop, 0.1s, spend success 20/5 | identical |
| OpenAI | /v1/messages | cut | 200, final message_stop, 0.1s, spend success 0/0 | 200, error api_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 0/0 |  |
| OpenAI | /v1/messages | empty | -, timeout, 45.0s, spend failed provider_error/502 0/0 | 502, http_error api_error : the provider closed the stream before its first event, 0.0s, spend failed provider_error/502 0/0 |  |
| Anthropic | /v1/chat/completions | whole | 200, [DONE], 0.2s, spend success 20/5 | 200, [DONE], 0.2s, spend success 20/5 | identical |
| Anthropic | /v1/chat/completions | cut | 200, [DONE], 0.1s, spend success 20/1 | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 20/1 |  |
| Anthropic | /v1/chat/completions | empty | 200, [DONE], 0.0s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Anthropic | /v1/responses | whole | 200, [DONE], 0.1s, spend success 20/5 | 200, [DONE], 0.1s, spend success 20/5 | identical |
| Anthropic | /v1/responses | cut | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 20/1 | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 20/1 |  |
| Anthropic | /v1/responses | empty | -, timeout, 45.0s, spend failed provider_error/502 0/0 | 502, http_error provider_error provider_error: the provider closed the stream before i..., 0.0s, spend failed provider_error/502 0/0 |  |
| Anthropic | /v1/messages | whole | 200, final message_stop, 0.1s, spend success 20/5 | 200, final message_stop, 0.1s, spend success 20/5 | identical |
| Anthropic | /v1/messages | cut | 200, eof, 0.1s, spend success 20/1 | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 20/1 |  |
| Anthropic | /v1/messages | empty | 200, eof, 0.0s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Gemini | /v1/chat/completions | whole | 200, [DONE], 0.2s, spend success 20/5 | 200, [DONE], 0.2s, spend success 20/5 | identical |
| Gemini | /v1/chat/completions | cut | 200, [DONE], 0.1s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 0/0 |  |
| Gemini | /v1/chat/completions | empty | -, timeout, 45.0s, spend failed provider_error/502 0/0 | 502, http_error provider_error provider_error: the provider closed the stream before i..., 0.0s, spend failed provider_error/502 0/0 |  |
| Gemini | /v1/responses | whole | 200, [DONE], 0.0s, spend success 20/5 | 200, [DONE], 0.0s, spend success 20/5 | identical |
| Gemini | /v1/responses | cut | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 0/0 |  |
| Gemini | /v1/responses | empty | 200, [DONE], 0.0s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Gemini | /v1/messages | whole | 200, final message_stop, 0.0s, spend success 20/5 | 200, final message_stop, 0.0s, spend success 20/5 | identical |
| Gemini | /v1/messages | cut | 200, final message_stop, 0.1s, spend success 20/2 | 200, error api_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 20/2 |  |
| Gemini | /v1/messages | empty | 200, final message_stop, 0.0s, spend success 0/0 | 200, error api_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Bedrock | /v1/chat/completions | whole | 200, [DONE], 0.2s, spend success 20/5 | 200, [DONE], 0.2s, spend success 20/5 | identical |
| Bedrock | /v1/chat/completions | cut | 200, error provider_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/502 0/0 | 200, error provider_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/502 0/0 |  |
| Bedrock | /v1/chat/completions | empty | 200, [DONE], 0.0s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Bedrock | /v1/responses | whole | 200, [DONE], 0.1s, spend success 20/5 | 200, [DONE], 0.1s, spend success 20/5 | identical |
| Bedrock | /v1/responses | cut | 200, error provider_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/0 0/0 | 200, error provider_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/0 0/0 |  |
| Bedrock | /v1/responses | empty | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Bedrock | /v1/messages | whole | 200, final message_stop, 0.1s, spend success 20/5 | 200, final message_stop, 0.1s, spend success 20/5 | identical |
| Bedrock | /v1/messages | cut | 200, error api_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/502 0/0 | 200, error api_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/502 0/0 |  |
| Bedrock | /v1/messages | empty | 200, final message_stop, 0.0s, spend success 0/0 | 200, error api_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Bedrock private endpoint | /v1/chat/completions | whole | 200, [DONE], 0.2s, spend success 20/5 | 200, [DONE], 0.2s, spend success 20/5 | identical |
| Bedrock private endpoint | /v1/chat/completions | cut | 200, error provider_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/502 0/0 | 200, error provider_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/502 0/0 |  |
| Bedrock private endpoint | /v1/chat/completions | empty | 200, [DONE], 0.0s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Bedrock private endpoint | /v1/responses | whole | 200, [DONE], 0.1s, spend success 20/5 | 200, [DONE], 0.1s, spend success 20/5 | identical |
| Bedrock private endpoint | /v1/responses | cut | 200, error provider_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/0 0/0 | 200, error provider_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/0 0/0 |  |
| Bedrock private endpoint | /v1/responses | empty | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Bedrock private endpoint | /v1/messages | whole | 200, final message_stop, 0.1s, spend success 20/5 | 200, final message_stop, 0.1s, spend success 20/5 | identical |
| Bedrock private endpoint | /v1/messages | cut | 200, error api_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/502 0/0 | 200, error api_error : bedrock stream error: unexpected EOF, 0.1s, spend failed provider_error/502 0/0 |  |
| Bedrock private endpoint | /v1/messages | empty | 200, final message_stop, 0.0s, spend success 0/0 | 200, error api_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Custom (OpenAI-compatible) | /v1/chat/completions | whole | 200, [DONE], 0.1s, spend success 20/5 | 200, [DONE], 0.1s, spend success 20/5 | identical |
| Custom (OpenAI-compatible) | /v1/chat/completions | cut | 200, [DONE], 0.1s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 0/0 |  |
| Custom (OpenAI-compatible) | /v1/chat/completions | empty | 200, [DONE], 0.0s, spend success 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Custom (OpenAI-compatible) | /v1/responses | whole | 200, [DONE], 0.1s, spend success 20/5 | 200, [DONE], 0.1s, spend success 20/5 | identical |
| Custom (OpenAI-compatible) | /v1/responses | cut | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 0/0 |  |
| Custom (OpenAI-compatible) | /v1/responses | empty | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 | 200, error provider_error : the provider's stream ended before its final event, 0.0s, spend failed provider_error/502 0/0 |  |
| Custom (OpenAI-compatible) | /v1/messages | whole | 200, final message_stop, 0.1s, spend success 20/5 | 200, final message_stop, 0.1s, spend success 20/5 | identical |
| Custom (OpenAI-compatible) | /v1/messages | cut | 200, final message_stop, 0.1s, spend success 0/0 | 200, error api_error : the provider's stream ended before its final event, 0.1s, spend failed provider_error/502 0/0 |  |
| Custom (OpenAI-compatible) | /v1/messages | empty | -, timeout, 45.0s, spend failed provider_error/502 0/0 | 502, http_error api_error : the provider closed the stream before its first event, 0.0s, spend failed provider_error/502 0/0 |  |
