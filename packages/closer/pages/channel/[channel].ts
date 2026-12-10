import type { NextPage, NextPageContext } from 'next';

const ChannelPage: NextPage = () => null;

ChannelPage.getInitialProps = async (context: NextPageContext) => {
  const { query, res } = context;
  const slug = query.channel;

  const destination = slug ? `/social/${slug}` : '/social';

  if (res) {
    res.writeHead(302, { Location: destination });
    res.end();
  } else if (typeof window !== 'undefined') {
    window.location.href = destination;
  }

  return {};
};

export default ChannelPage;
