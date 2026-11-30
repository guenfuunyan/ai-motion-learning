import type { ReactNode } from 'react';

export interface Column<T> {
    header: string;
    render: (row: T) => ReactNode;
}

export function AdminTable<T>(props: {
    columns: Column<T>[];
    rows: T[];
    rowKey: (row: T) => string;
    actions?: (row: T) => ReactNode;
}) {
    if (props.rows.length === 0) return null;
    return (
        <div className="table-scroll">
            <table>
                <thead>
                    <tr>
                        {props.columns.map((c) => (
                            <th key={c.header}>{c.header}</th>
                        ))}
                        {props.actions && <th>Thao tác</th>}
                    </tr>
                </thead>
                <tbody>
                    {props.rows.map((row) => (
                        <tr key={props.rowKey(row)}>
                            {props.columns.map((c) => (
                                <td key={c.header}>{c.render(row)}</td>
                            ))}
                            {props.actions && (
                                <td>
                                    <div className="row nowrap">{props.actions(row)}</div>
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
