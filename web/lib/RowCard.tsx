import { ReactNode } from "react";
import { Card } from "antd";
import { RightOutlined } from "@ant-design/icons";

export default function RowCard({
  title,
  meta,
  icon,
  onClick,
}: {
  title: ReactNode;
  meta: ReactNode;
  icon?: ReactNode;
  onClick: () => void;
}) {
  return (
    <Card hoverable onClick={onClick} style={{ height: "100%" }}>
      <div className="u-row">
        {icon && <div className="u-row-icon">{icon}</div>}
        <div className="u-row-main">
          <div className="u-row-title">{title}</div>
          {meta}
        </div>
        <RightOutlined style={{ color: "#9ca3af" }} />
      </div>
    </Card>
  );
}
