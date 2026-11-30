import type { ReactNode } from 'react';
import './admin.css';

export interface Column<T> {
    header: string;
    render: (row: T) => ReactNode;
}

export function AdminTable<T>(props: {
    columns: Column<T>[];
    rows: T[];
    rowKey: (row: T) => string;
    actions?: (row: T) => ReactNode;
    /** Tên bảng cho trình đọc màn hình (vùng cuộn ngang). */
    label?: string;
}) {
    if (props.rows.length === 0) return null;
    return (
        // tabIndex: bàn phím cuộn được bảng rộng trên màn nhỏ
        <div className="table-scroll" role="region" aria-label={props.label ?? 'Bảng dữ liệu'} tabIndex={0}>
            <table>
                <thead>
                    <tr>
                        {props.columns.map((c) => (
                            <th key={c.header} scope="col">
                                {c.header}
                            </th>
                        ))}
                        {props.actions && (
                            <th scope="col" className="col-actions">
                                Thao tác
                            </th>
                        )}
                    </tr>
                </thead>
                <tbody>
                    {props.rows.map((row) => (
                        <tr key={props.rowKey(row)}>
                            {props.columns.map((c) => (
                                <td key={c.header}>{c.render(row)}</td>
                            ))}
                            {props.actions && (
                                <td className="col-actions">
                                    <div className="table-actions">{props.actions(row)}</div>
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
