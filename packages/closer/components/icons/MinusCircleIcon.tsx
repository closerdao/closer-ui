interface Props {
  width?: string | number;
  height?: string | number;
}

const MinusCircleIcon = ({ width, height }: Props) => (
  <svg
    width={width || '32'}
    height={height || '32'}
    viewBox={`0 0 ${width || '32'} ${height || '32'}`}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <g clipPath="url(#clip0_790_966)">
      <path
        d="M16 32C7.17725 32 0 24.8228 0 16C0 7.17725 7.17725 0 16 0C24.8228 0 32 7.17725 32 16C32 24.8228 24.8228 32 16 32ZM16 2C8.28003 2 2 8.28003 2 16C2 23.72 8.28003 30 16 30C23.72 30 30 23.72 30 16C30 8.28003 23.72 2 16 2Z"
        fill="#9A9A9A"
      />
      <path
        d="M23 17H9C8.448 17 8 16.552 8 16C8 15.448 8.448 15 9 15H23C23.552 15 24 15.448 24 16C24 16.552 23.552 17 23 17Z"
        fill="#9A9A9A"
      />
    </g>
    <defs>
      <clipPath id="clip0_790_966">
        <rect width="32" height="32" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

export default MinusCircleIcon;
