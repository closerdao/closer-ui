import MinusCircleIcon from './icons/MinusCircleIcon';
import PlusCircleIcon from './icons/PlusCircleIcon';

interface Props {
  value?: number;
  minValue?: number;
  maxValue?: number;
  setFn?: (update: (prevValue: number) => number) => void;
}

const Counter = ({
  value = 0,
  minValue = 0,
  maxValue = 999999999,
  setFn = (_v) => {},
}: Props) => {
  const increment = () => {
    if (value < maxValue) {
      setFn((prevValue) => prevValue + 1);
    }
  };
  const decrement = () => {
    if (value > minValue) {
      setFn((prevValue) => prevValue - 1);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {value}
      <button className="" onClick={decrement}>
        <MinusCircleIcon />
      </button>
      <button className="" onClick={increment}>
        <PlusCircleIcon />
      </button>
    </div>
  );
};

export default Counter;
