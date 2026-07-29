import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import EmptyState from "../components/common/EmptyState";
import Button from "../components/common/Button";

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl pt-12">
      <EmptyState
        icon={Compass}
        title="Trang này không tồn tại"
        description="Liên kết có thể đã thay đổi hoặc nội dung không còn khả dụng."
        action={<Link to="/"><Button>Về bảng tin</Button></Link>}
      />
    </div>
  );
}

