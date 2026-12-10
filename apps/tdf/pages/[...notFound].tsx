import { Page404 } from 'closer';
import type { GetServerSideProps } from 'next';

// Keeps unmatched nested paths on the same 404 page; without it the App Router's bare not-found page answers them.
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.statusCode = 404;
  return { props: {} };
};

export default Page404;
