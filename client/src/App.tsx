import { useEffect, useState } from 'react';
import { yTable } from './yjs';

export default function App() {

  const [, forceUpdate] = useState({});

  useEffect(() => {
    const observer = () => forceUpdate({});
    yTable.observe(observer);
    return () => {
      yTable.unobserve(observer);
    };
  }, []);

  const rows = yTable.toArray();

  const updateCell = (rowIndex: number, key: string, value: string) => {
    const row = {...rows[rowIndex], [key]: value};
    yTable.delete(rowIndex, 1);
    yTable.insert(rowIndex, [row]);
  }

  const addRow = () => {
    yTable.push([{name: '', age: ''}]);
  }

    return (<div style={{padding: 20}}>
      <h2>Collaborative Table</h2>

      <button onClick={addRow}>Add Row</button>

      <table border={1} cellPadding={8} style={{margin: '20px 0'}}>
        <thead>
          <tr>
            <th>Name</th>
            <th>Age</th>
          </tr>
        </thead>

        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
                <td>
                  <input type="text" value={row.name} onChange={(e) => updateCell(i, 'name', e.target.value)} />
                </td>
                <td>
                  <input type="text" value={row.age} onChange={(e) => updateCell(i, 'age', e.target.value)} />
                </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>)
}
