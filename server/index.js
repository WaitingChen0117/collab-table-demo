import http from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

const server = http.createServer();
const wss = new WebSocketServer({server});

// 存储每个房间的文档和连接
const docs = new Map();

// 消息类型常量
const messageSync = 0;
const messageAwareness = 1;
const messageAuth = 2;
const messageQueryAwareness = 3;

function getDoc(roomName) {
    if (!docs.has(roomName)) {
        const doc = new Y.Doc();
        const awareness = new awarenessProtocol.Awareness(doc);
        docs.set(roomName, {
            doc,
            awareness,
            clients: new Set()
        });
    }
    return docs.get(roomName);
}

function setupWSConnection(conn, req) {
    // 从 URL 中提取房间名
    const url = new URL(req.url, `http://${req.headers.host}`);
    const roomName = url.pathname.slice(1) || 'default';
    
    const room = getDoc(roomName);
    const { doc, awareness, clients } = room;
    
    // 创建编码器和解码器
    const encoder = encoding.createEncoder();
    const decoder = decoding.createDecoder(new Uint8Array());
    
    // 发送初始同步消息
    encoding.writeVarUint(encoder, messageSync);
    syncProtocol.writeSyncStep1(encoder, doc);
    if (encoding.length(encoder) > 1) {
        conn.send(encoding.toUint8Array(encoder));
    }
    
    // 发送当前 awareness 状态
    const awarenessStates = awarenessProtocol.encodeAwarenessUpdate(
        awareness,
        Array.from(awareness.getStates().keys())
    );
    
    // 发送 awareness 更新
    if (awarenessStates.length > 0) {
        const awarenessEncoder = encoding.createEncoder();
        encoding.writeVarUint(awarenessEncoder, messageAwareness);
        encoding.writeVarUint8Array(awarenessEncoder, awarenessStates);
        conn.send(encoding.toUint8Array(awarenessEncoder));
    }
    
    // 处理接收到的消息
    conn.on('message', (message) => {
        try {
            const decoder = decoding.createDecoder(new Uint8Array(message));
            const encoder = encoding.createEncoder();
            const messageType = decoding.readVarUint(decoder);
            
            switch (messageType) {
                case messageSync:
                    encoding.writeVarUint(encoder, messageSync);
                    const syncMessageType = syncProtocol.readSyncMessage(
                        decoder,
                        encoder,
                        doc,
                        conn
                    );
                    if (encoding.length(encoder) > 1) {
                        const reply = encoding.toUint8Array(encoder);
                        console.log('reply', reply);
                        if (syncMessageType === syncProtocol.messageYjsSyncStep1) {
                            // 这是同步请求，只回复给发送者
                            conn.send(reply);
                        } else if (syncMessageType === syncProtocol.messageYjsUpdate) {
                            // 这是更新消息，广播给所有其他客户端
                            clients.forEach(client => {
                                if (client !== conn && client.readyState === WebSocket.OPEN) {
                                    client.send(reply);
                                }
                            });
                        } else {
                            // 其他类型的同步消息，只回复给发送者
                            conn.send(reply);
                        }
                    }
                    break;
                    
                case messageQueryAwareness:
                    encoding.writeVarUint(encoder, messageAwareness);
                    encoding.writeVarUint8Array(
                        encoder,
                        awarenessProtocol.encodeAwarenessUpdate(
                            awareness,
                            Array.from(awareness.getStates().keys())
                        )
                    );
                    if (encoding.length(encoder) > 1) {
                        conn.send(encoding.toUint8Array(encoder));
                    }
                    break;
                    
                case messageAwareness:
                    const awarenessUpdateData = decoding.readVarUint8Array(decoder);
                    awarenessProtocol.applyAwarenessUpdate(
                        awareness,
                        awarenessUpdateData,
                        conn
                    );
                    // 广播 awareness 更新给所有其他客户端
                    const awarenessUpdateEncoder = encoding.createEncoder();
                    encoding.writeVarUint(awarenessUpdateEncoder, messageAwareness);
                    encoding.writeVarUint8Array(awarenessUpdateEncoder, awarenessUpdateData);
                    const awarenessMessage = encoding.toUint8Array(awarenessUpdateEncoder);
                    clients.forEach(client => {
                        if (client !== conn && client.readyState === WebSocket.OPEN) {
                            client.send(awarenessMessage);
                        }
                    });
                    break;
                    
                case messageAuth:
                    // 处理认证消息（如果需要）
                    break;
            }
        } catch (err) {
            console.error('Error handling message:', err);
        }
    });
    
    // 监听文档更新并广播（当其他连接导致更新时）
    const updateHandler = (update, origin) => {
        // 只有当更新不是来自当前连接时才广播
        // 这样可以避免循环广播
        if (origin !== conn) {
            const updateEncoder = encoding.createEncoder();
            encoding.writeVarUint(updateEncoder, messageSync);
            encoding.writeVarUint8Array(updateEncoder, update);
            const message = encoding.toUint8Array(updateEncoder);
            clients.forEach(client => {
                if (client !== conn && client.readyState === WebSocket.OPEN) {
                    client.send(message);
                }
            });
        }
    };
    
    doc.on('update', updateHandler);
    
    // 监听 awareness 更新并广播
    const awarenessUpdateHandler = ({ added, updated, removed }, origin) => {
        if (origin !== conn) {
            const changedClients = added.concat(updated).concat(removed);
            const awarenessUpdate = awarenessProtocol.encodeAwarenessUpdate(
                awareness,
                changedClients
            );
            if (awarenessUpdate.length > 0) {
                const awarenessEncoder = encoding.createEncoder();
                encoding.writeVarUint(awarenessEncoder, messageAwareness);
                encoding.writeVarUint8Array(awarenessEncoder, awarenessUpdate);
                const message = encoding.toUint8Array(awarenessEncoder);
                clients.forEach(client => {
                    if (client !== conn && client.readyState === WebSocket.OPEN) {
                        client.send(message);
                    }
                });
            }
        }
    };
    
    awareness.on('update', awarenessUpdateHandler);
    
    // 添加到客户端列表
    clients.add(conn);
    
    // 清理连接
    conn.on('close', () => {
        clients.delete(conn);
        // 移除该连接的 awareness 状态
        const clientID = doc.clientID;
        awarenessProtocol.removeAwarenessStates(awareness, [clientID], null);
        doc.off('update', updateHandler);
        awareness.off('update', awarenessUpdateHandler);
        
        // 如果房间没有客户端了，清理文档
        if (clients.size === 0) {
            docs.delete(roomName);
        }
    });
}

wss.on('connection', (conn, req) => {
    setupWSConnection(conn, req);
});

server.listen(1234, () => {
    console.log('✅ WebSocket server running at ws://localhost:1234')
})