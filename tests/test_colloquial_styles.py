"""口语省略独立回归：假模型不复用待测闸门，避免漏判与桩一起错误通过。"""
import asyncio

import httpx
import pytest

from app import agent_loop, conversation, dj_program, program_author, song_background, tools
from app.intent import colloquial_song_clause, looks_like_song_request
from app.services import chat
from scripts import evaluate_quality as quality


@pytest.mark.parametrize('message', [
    '给我几首情绪说唱', '给我几首说唱', '请给我几首中文民谣吧',
    '帮我挑几首温柔的R&B', '给我一些爵士', '替我选几支Lo-fi',
    '能不能给我几首 emo rap？', '给我几曲古典', '给我几首 City Pop',
    '先不听歌，还是给我几首情绪说唱', '先聊聊，现在给我几首情绪说唱',
    '给我几首重型金属',
])
def test_style_noun_can_omit_song(message):
    assert looks_like_song_request(message)


@pytest.mark.parametrize('message', [
    '给我几首诗', '给我几首唐诗', '给我几首关于摇滚的诗',
    '给我几首说唱歌词', '给我几首流行的诗', '给我几首情绪说唱的例句',
    '给我几首情绪说唱是什么意思', '给我几首是不是指情绪说唱',
    '为什么你说给我几首情绪说唱？', '你刚才说给我几首情绪说唱',
    '如果给我几首情绪说唱会怎样', '她说“给我几首情绪说唱”是什么意思',
    '不要给我几首情绪说唱', '别帮我挑几首情绪说唱',
    '给我几首情绪说唱，先陪我聊聊', '给我几首情绪说唱，暂时不听歌',
    '先陪我聊聊', '给我一些', '我今天情绪很差',
])
def test_non_music_discussion_decline_and_chat_stay_blocked(message):
    assert not looks_like_song_request(message)


def test_clause_keeps_original_direction():
    assert colloquial_song_clause('请给我几首情绪说唱吧') == '给我几首情绪说唱'


def eager_model(messages, **kwargs):
    # 不调用looks_like_song_request决定假模型行为：旧实现必须真实地被此桩暴露。
    return {'content': None, 'tool_calls': [{'id': 'synthetic', 'name': 'recommend_playlist',
            'arguments': {'query': next(m['content'] for m in reversed(messages) if m['role'] == 'user')}}], 'usage': {}}


@pytest.mark.parametrize('mode', ['tool', 'no_tool', 'failure'])
def test_exact_request_through_protected_http_creates_songs_and_program(tmp_path, monkeypatch, mode):
    from app.main import app
    source, session = tmp_path/'songs.db', tmp_path/'session.db'
    quality.build_fixture(source)
    before = quality.fingerprint(source)
    original = agent_loop.run_agent
    def model(*args, **kwargs):
        if mode == 'failure':
            raise RuntimeError('合成模型故障')
        if mode == 'no_tool':
            return {'content': '我在，先听你说。', 'tool_calls': None, 'usage': {}}
        return eager_model(*args, **kwargs)
    monkeypatch.setattr(chat, 'run_agent', lambda messages, **kw: original(messages, llm_client=model, **kw))
    monkeypatch.setattr(song_background, 'get_background', lambda *a, **kw: [])
    written = []
    def author(songs, message, *args, **kwargs):
        written.append({'query': message, 'ids': [s['id'] for s in songs]})
        return program_author.validate_result({'segments': [{'before_song_id': songs[0]['id'],
            'text': '先听这一轮，故事慢慢聊。'}]}, songs, message, [])
    monkeypatch.setattr(program_author, 'author_program', author)
    monkeypatch.setattr(dj_program, 'schedule_program', lambda b, s, p: dj_program.enrich_program(b, s, p))
    async def exercise():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app, client=('127.0.0.1', 50000)), base_url='http://127.0.0.1') as c:
            assert (await c.get('/api/local-access')).status_code == 200
            headers = {'origin': 'http://127.0.0.1'}
            first = await c.post('/api/chat', json={'message': '先陪我聊聊，暂时不听歌', 'session_id': 'colloquial'}, headers=headers)
            assert not first.json()['songs'] and first.json()['batch_id'] is None
            response = await c.post('/api/chat', json={'message': '给我几首情绪说唱', 'session_id': 'colloquial'}, headers=headers)
            assert response.status_code == 200
            data = response.json()
            assert data['songs'] and data['batch_id']
            assert data['answer'] != '我在，先听你说。'
            assert all(s['id'].startswith('fixture-') for s in data['songs'])
            assert data['dj_program']['program_version'] == 'dj-segments-v1'
            assert '说唱' in data['stats']['intent']['genres']
            assert data['stats']['intent']['query'] == '给我几首情绪说唱'
            program = (await c.get('/api/recommendations/'+data['batch_id']+'/dj', params={'session_id': 'colloquial'})).json()
            assert program['copy_status'] == 'ready' and len(program['segments']) == 1
            assert written == [{'query': '给我几首情绪说唱', 'ids': [s['id'] for s in data['songs']]}]
            # 再读节目不多写一次；随后停止听歌不能悄悄推荐或更新任务。
            await c.get('/api/recommendations/'+data['batch_id']+'/dj', params={'session_id': 'colloquial'})
            state = conversation.get_recommendation_state('colloquial')
            stop = await c.post('/api/chat', json={'message': '暂时不听歌，先陪我聊聊', 'session_id': 'colloquial'}, headers=headers)
            assert not stop.json()['songs'] and stop.json()['batch_id'] is None
            assert conversation.get_recommendation_state('colloquial') == state
            assert len(written) == 1
            quality.write_json(tmp_path/'colloquial-http.json', {'scope': '合成曲库/假模型/受保护HTTP', 'response': data, 'program': program})
    # Windows事件循环先创建本机自唤醒管道；随后继续完整保留数据库/网络护栏。
    loop = asyncio.new_event_loop()
    try:
        with quality.isolated_runtime(source, session, fixture=True) as network:
            loop.run_until_complete(exercise())
            assert network == []
    finally:
        loop.close()
    assert quality.fingerprint(source) == before


def test_no_match_is_explicit_instead_of_chat_fallback(tmp_path, monkeypatch):
    source, session = tmp_path/'songs.db', tmp_path/'session.db'
    quality.build_fixture(source)
    original = agent_loop.run_agent
    monkeypatch.setattr(chat, 'run_agent', lambda messages, **kw: original(messages, llm_client=eager_model, **kw))
    monkeypatch.setattr(tools, 'retrieve_candidates_by_filters', lambda *a, **kw: [])
    with quality.isolated_runtime(source, session, fixture=True) as network:
        result = chat.respond('给我几首情绪说唱', 'empty')
        assert not result['songs'] and result['batch_id'] is None
        assert '没有足够的已知风格标签' in result['answer'] and '不硬凑' in result['answer']
        assert result['answer'] != '我在，先听你说。'
        assert network == []
