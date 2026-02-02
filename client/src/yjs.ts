import * as Y from 'yjs';
import {WebsocketProvider} from 'y-websocket';

export const ydoc = new Y.Doc();

export const provider = new WebsocketProvider('ws://localhost:1234', 'demo-table-room', ydoc);

export const yTable = ydoc.getArray<any>('table');

if(yTable.length === 0) {
    yTable.push(['name', 'age']);
}