import urllib.request
import json

def test():
    # 1. Login
    req = urllib.request.Request(
        'http://localhost:8000/api/v1/auth/login-json',
        data=json.dumps({'email':'testuser@example.com','password':'Password123!'}).encode('utf-8'),
        headers={'Content-Type':'application/json'}
    )
    res = urllib.request.urlopen(req)
    data = json.loads(res.read().decode())
    token = data['access_token']
    print('TOKEN OK:', token[:20])

    # 2. Create project
    req = urllib.request.Request(
        'http://localhost:8000/api/v1/projects/',
        data=json.dumps({'name':'Test Project','description':'Testing paper upload'}).encode('utf-8'),
        headers={'Content-Type':'application/json', 'Authorization': f'Bearer {token}'}
    )
    res = urllib.request.urlopen(req)
    proj = json.loads(res.read().decode())
    proj_id = proj['id']
    print('PROJECT ID:', proj_id)

    # 3. Upload paper
    boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW'
    body_parts = [
        f'--{boundary}'.encode(),
        b'Content-Disposition: form-data; name="project_id"',
        b'',
        proj_id.encode(),
        f'--{boundary}'.encode(),
        b'Content-Disposition: form-data; name="file"; filename="test.pdf"',
        b'Content-Type: application/pdf',
        b'',
        b'Dummy PDF text content for RAG testing.',
        f'--{boundary}--'.encode(),
        b''
    ]
    body_bytes = b'\r\n'.join(body_parts)

    req = urllib.request.Request(
        'http://localhost:8000/api/v1/papers/upload',
        data=body_bytes,
        headers={
            'Content-Type': f'multipart/form-data; boundary={boundary}',
            'Authorization': f'Bearer {token}'
        }
    )
    try:
        res = urllib.request.urlopen(req)
        print('UPLOAD SUCCESS:', res.read().decode())
    except Exception as e:
        if hasattr(e, 'read'):
            print('UPLOAD ERR:', e.read().decode())
        else:
            print('UPLOAD ERR:', e)

if __name__ == '__main__':
    test()
