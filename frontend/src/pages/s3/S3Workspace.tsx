import { Splitter } from '@mantine/core';
import { useNavbarSplit } from '@/common/utils/navbarSize';
import S3Navbar from '@/pages/s3/navbar/S3Navbar';
import S3TabPage from '@/pages/s3/S3TabPage';

/** Nội dung chế độ S3: thanh điều hướng (profile) và trang tab, dùng cùng tỷ lệ chia và padding như chế độ SQL. */
function S3Workspace() {
  const navbar = useNavbarSplit();

  return (
    <Splitter {...navbar.splitter} h="100%" lineSize={1} withHandle={false} classNames={{ handle: 'ds-split' }}>
      {/* miw: trên cửa sổ hẹp, 18% không đủ cho thẻ profile và cây. */}
      <Splitter.Pane {...navbar.pane} miw="15rem" p="0.25rem">
        <S3Navbar />
      </Splitter.Pane>
      <Splitter.Pane defaultSize={82} min="50%" p="0.25rem">
        <S3TabPage />
      </Splitter.Pane>
    </Splitter>
  );
}

export default S3Workspace;
